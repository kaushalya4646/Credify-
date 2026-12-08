// Two tabs of one signed-in candidate (a shared session) when maintenance starts: both end
// up on /maintenance with the estimate. And outside maintenance, signing out in one tab
// still sends the other to the login page with "signed out in another tab".
// Maintenance is always left off, with nothing scheduled.
// usage (backend + frontend running, local database): node tests/e2e/maintenance-tabs.test.js
const { spawn } = require("child_process");
const path = require("path");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const PORT = 9441;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d !== "" ? " — " + d : ""}`); };
async function call(method, p, body, token) {
  const h = { "Content-Type": "application/json" };
  if (token) h.Authorization = "Bearer " + token;
  const r = await fetch(API + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return [r.status, await r.json().catch(() => null)];
}
// Maintenance back to off, nothing scheduled, no estimate. Through the admin API first, which
// the running server applies at once; then directly as a backstop, waiting out the server's
// 5-second settings cache if that changed anything (so the next suite sees it off).
async function resetMaintenance() {
  try {
    const [, a] = await call("POST", "/auth/login", { email: "admin@test.com", password: "test1234" });
    if (a?.token) {
      await call("DELETE", "/admin/maintenance/schedule", null, a.token);
      await call("PUT", "/admin/settings", { platformDisabled: false }, a.token);
    }
  } catch {}
  const r = await prisma.settings.findUnique({ where: { id: "singleton" } });
  if (r.platformDisabled || r.maintenanceScheduledAt || r.maintenanceEstimatedEndAt) {
    await prisma.settings.update({ where: { id: "singleton" }, data: { platformDisabled: false, maintenanceScheduledAt: null, maintenanceEstimatedEndAt: null } });
    await sleep(6000);
  }
}
const waitForServers = async () => { for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok && (await fetch(APP)).ok) return; } catch {} await sleep(500); } };
async function openTab() {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  const send = (m, p = {}) => new Promise((r, j) => { const i = ++id; const to = setTimeout(() => { pend.delete(i); j(new Error(`${m} timed out`)); }, 30000); pend.set(i, (v) => { clearTimeout(to); r(v); }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]); });
  await send("Page.enable"); await send("Runtime.enable");
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const b = {
    errs, ev,
    go: async (u) => { await send("Page.navigate", { url: APP + u }); await sleep(1500); },
    waitFor: async (expr, ms = 10000) => { for (let i = 0; i < ms / 200; i++) { const v = await ev(expr); if (v) return v; await sleep(200); } return null; },
    setVal: (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`),
    clickText: (txt) => ev(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true; })()`),
    path: () => ev(`location.pathname`),
  };
  return b;
}
(async () => {
  let chrome;
  try {
    await waitForServers();
    await resetMaintenance();
    chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(OUT, "chrome-tabs-maint")}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" });
    for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
    const T1 = await openTab(), T2 = await openTab();
    await T1.go("/login"); await T1.ev(`localStorage.clear(); sessionStorage.clear(); true`); await T1.go("/login"); // clear on the app's origin: the profile persists await T1.waitFor(`!!document.getElementById('email')`);
    await T1.setVal("#email", "candidate@test.com"); await T1.setVal("#password", "test1234"); await T1.clickText("Log in");
    check("tab 1: candidate dashboard", await T1.waitFor(`location.pathname === '/candidate/dashboard'`));
    await T2.go("/candidate/assessments");
    check("tab 2: same session, assessments page", await T2.waitFor(`location.pathname === '/candidate/assessments'`));
    const [, admin] = await call("POST", "/auth/login", { email: "admin@test.com", password: "test1234" });
    await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin.token);
    await call("PUT", "/admin/maintenance/estimated-end", { amount: 1, unit: "hours" }, admin.token);
    check("both tabs end up on /maintenance when it starts", (await T1.waitFor(`location.pathname === '/maintenance'`, 25000)) && (await T2.waitFor(`location.pathname === '/maintenance'`, 8000)), `${await T1.path()} / ${await T2.path()}`);
    check("both show the estimate", (await T1.waitFor(`!!document.querySelector('[data-testid=maintenance-estimate]')`, 6000)) && (await T2.waitFor(`!!document.querySelector('[data-testid=maintenance-estimate]')`, 6000)));
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin.token);

    console.log("\nOutside maintenance, the other-tab sign-out is unchanged:");
    await T1.go("/login"); await T1.waitFor(`!!document.getElementById('email')`);
    await T1.setVal("#email", "candidate@test.com"); await T1.setVal("#password", "test1234"); await T1.clickText("Log in");
    await T1.waitFor(`location.pathname === '/candidate/dashboard'`);
    await T2.go("/candidate/assessments"); await T2.waitFor(`location.pathname === '/candidate/assessments'`);
    // The profile menu: the header button showing the signed-in user's name (not just any
    // button with a round element; the notifications badge is round too).
    await T1.ev(`(() => { const name = JSON.parse(localStorage.getItem("credify_user")).name; const b = document.querySelector("[aria-label='Profile menu']") || [...document.querySelectorAll("header button")].find((x) => x.textContent.includes(name)); b.click(); return true; })()`);
    await sleep(300); await T1.clickText("Log out");
    check("tab 2 goes to the login page (not /maintenance)", await T2.waitFor(`location.pathname === '/login'`, 6000));
    await sleep(2000);
    check("…and stays there with 'signed out in another tab'", (await T2.path()) === "/login" && /signed out in another tab/i.test(await T2.ev(`document.body.innerText`)));
    check("no uncaught page errors", [...T1.errs, ...T2.errs].length === 0, [...T1.errs, ...T2.errs].join(" | "));
  } catch (e) { check("script error", false, e.stack); }
  finally {
    await resetMaintenance();
    chrome?.kill(); await prisma.$disconnect();
    console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
