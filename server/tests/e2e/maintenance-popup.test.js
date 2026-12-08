// The warning shown before scheduled maintenance: the red countdown banner and the
// dismissible popup. Covers when it appears (candidates and recruiters, not admins), its
// message, accessibility and live countdown, the red styling, closing it with ×, "OK, got it"
// and Escape, staying closed across reloads and pages (remembered per tab and per scheduled
// start time), showing again for a new schedule and in a new tab, and an open popup not
// stopping the sign-out when maintenance starts.
// Takes about 2 minutes. Maintenance is always left off, with nothing scheduled.
// usage (backend + frontend running, local database): node tests/e2e/maintenance-popup.test.js
const { spawn } = require("child_process");
const path = require("path");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d !== "" ? " — " + d : ""}`); };
const row = () => prisma.settings.findUnique({ where: { id: "singleton" } });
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
const chromes = [];
async function launch(port, profile) {
  chromes.push(spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(OUT, profile)}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" }));
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await sleep(250); } }
}
async function tab(port, existing = true) {
  let t;
  if (existing) { for (let i = 0; i < 40 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} if (!t) await sleep(250); } }
  else t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  const send = (m, p = {}) => new Promise((r, j) => { const i = ++id; const to = setTimeout(() => { pend.delete(i); j(new Error(`${m} timed out`)); }, 30000); pend.set(i, (v) => { clearTimeout(to); r(v); }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]); });
  await send("Page.enable"); await send("Runtime.enable");
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const b = {
    errs, ev, send,
    go: async (u) => { await send("Page.navigate", { url: APP + u }); await sleep(1500); },
    reload: async () => { await send("Page.reload"); await sleep(1500); },
    waitFor: async (expr, ms = 10000) => { for (let i = 0; i < ms / 200; i++) { const v = await ev(expr); if (v) return v; await sleep(200); } return null; },
    setVal: (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`),
    clickText: (txt) => ev(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true; })()`),
    popup: () => ev(`!!document.querySelector('[data-testid=maintenance-popup]')`),
    banner: () => ev(`!!document.querySelector('[data-testid=maintenance-banner]')`),
    path: () => ev(`location.pathname`),
  };
  b.login = async (email) => {
    // Clear on the app's own origin: the browser profile persists between runs.
    await b.go("/login");
    await b.ev(`localStorage.clear(); sessionStorage.clear(); true`);
    await b.go("/login"); await b.waitFor(`!!document.getElementById('email')`);
    await b.setVal("#email", email); await b.setVal("#password", "test1234"); await b.clickText("Log in");
    return b.waitFor(`location.pathname.endsWith('/dashboard')`);
  };
  return b;
}
const KEY = "credify_maintenance_popup_dismissed:";

(async () => {
  try {
    await waitForServers();
    await resetMaintenance();
    const [, adminLogin] = await call("POST", "/auth/login", { email: "admin@test.com", password: "test1234" });
    const admin = adminLogin.token;
    await launch(9451, "chrome-popup-cand"); await launch(9452, "chrome-popup-rec"); await launch(9453, "chrome-popup-admin");
    const C = await tab(9451), R = await tab(9452), A = await tab(9453);
    check("candidate, recruiter and admin signed in", (await C.login("candidate@test.com")) && (await R.login("recruiter@test.com")) && (await A.login("admin@test.com")));

    console.log("=== Nothing scheduled");
    await sleep(2000);
    check("no popup and no banner", !(await C.popup()) && !(await C.banner()));

    console.log("\n=== First schedule: popup appears");
    await call("POST", "/admin/maintenance/schedule", { amount: 5, unit: "minutes" }, admin);
    await call("PUT", "/admin/maintenance/estimated-end", { amount: 1, unit: "hours" }, admin);
    const first = (await row()).maintenanceScheduledAt.toISOString();
    check("candidate: popup appears within one poll", await C.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    check("candidate: banner shows too", await C.banner());
    const pText = await C.ev(`document.querySelector('[data-testid=maintenance-popup]').innerText`);
    check("popup message: maintenance coming, when, signed out (and expected back)", /Scheduled maintenance/.test(pText) && /unavailable for maintenance in \d+m \d+s/.test(pText) && /at \d{1,2}:\d{2}:\d{2}/.test(pText) && /signed out when it starts/.test(pText) && /Expected back by/.test(pText), pText.replace(/\s+/g, " "));
    check("popup is a modal alert dialog with a labelled × close button, focused", await C.ev(`(() => { const d=document.querySelector('[data-testid=maintenance-popup]'); const x=[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='×'); return d.getAttribute('role')==='alertdialog' && d.getAttribute('aria-modal')==='true' && x?.getAttribute('aria-label')==='Close' && document.activeElement===x; })()`));
    const p1 = await C.ev(`+/(\\d+)s/.exec(document.querySelector('[data-testid=maintenance-popup-countdown]').textContent)[1]`); await sleep(2000);
    const p2 = await C.ev(`+/(\\d+)s/.exec(document.querySelector('[data-testid=maintenance-popup-countdown]').textContent)[1]`);
    check("popup countdown is live", p1 !== p2, `${p1}s -> ${p2}s`);
    check("recruiter: popup appears too", await R.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    await A.go("/admin/settings"); await sleep(2500);
    check("admin: no popup, no banner", !(await A.popup()) && !(await A.banner()));

    console.log("\n=== Red styling");
    const colors = await C.ev(`(() => {
      const banner = document.querySelector('[data-testid=maintenance-banner]');
      const icon = banner.querySelector('[aria-hidden=true].text-lg');
      const probe = (cls, prop) => { const d = document.createElement('div'); d.className = cls; document.body.appendChild(d); const v = getComputedStyle(d)[prop]; d.remove(); return v; };
      const cs = getComputedStyle(banner);
      return { cls: banner.className, bg: cs.backgroundColor, border: cs.borderTopColor, text: cs.color, icon: getComputedStyle(icon).color,
        red50: probe('bg-red-50', 'backgroundColor'), red300: probe('border-t border-red-300', 'borderTopColor'), red900: probe('text-red-900', 'color'), red600: probe('text-red-600', 'color'),
        amber50: probe('bg-amber-50', 'backgroundColor') };
    })()`);
    check("banner classes are red, no amber", /bg-red-50/.test(colors.cls) && /border-red-300/.test(colors.cls) && /text-red-900/.test(colors.cls) && !/amber/.test(colors.cls), colors.cls);
    check("banner background renders red-50 (not amber-50)", colors.bg === colors.red50 && colors.bg !== colors.amber50, `${colors.bg} vs amber ${colors.amber50}`);
    check("banner border red-300, text red-900, icon red-600", colors.border === colors.red300 && colors.text === colors.red900 && colors.icon === colors.red600);
    check("popup header is red-600", await C.ev(`(() => { const h=document.querySelector('[data-testid=maintenance-popup] .bg-red-600'); const d=document.createElement('div'); d.className='bg-red-600'; document.body.appendChild(d); const ok = !!h && getComputedStyle(h).backgroundColor===getComputedStyle(d).backgroundColor; d.remove(); return ok; })()`));

    console.log("\n=== Dismiss with ×");
    await C.ev(`[...document.querySelectorAll('[data-testid=maintenance-popup] button')].find(b=>b.textContent.trim()==='×').click(); true`);
    await sleep(300);
    check("popup closes", !(await C.popup()));
    check("banner stays", await C.banner());
    check("dismissal stored in sessionStorage, keyed to the start time", (await C.ev(`sessionStorage.getItem(${JSON.stringify(KEY + first)})`)) === "1");
    const b1 = await C.ev(`document.querySelector('[data-testid=maintenance-countdown]').textContent`); await sleep(2000);
    check("banner countdown still ticking", b1 !== (await C.ev(`document.querySelector('[data-testid=maintenance-countdown]').textContent`)));
    await C.reload();
    await C.waitFor(`!!document.querySelector('[data-testid=maintenance-banner]')`, 11500); await sleep(3000);
    check("after reload: banner back, popup stays closed", (await C.banner()) && !(await C.popup()));
    await C.go("/candidate/assessments");
    await C.waitFor(`!!document.querySelector('[data-testid=maintenance-banner]')`, 11500); await sleep(2500);
    check("after navigating to another page: banner, no popup", (await C.banner()) && !(await C.popup()) && (await C.path()) === "/candidate/assessments");
    await sleep(11000);
    check("still closed after a further poll", (await C.banner()) && !(await C.popup()));
    check("recruiter's popup unaffected by the candidate closing theirs", await R.popup());
    await R.clickText("OK, got it"); await sleep(300);
    check("recruiter closes with 'OK, got it'; banner stays", !(await R.popup()) && (await R.banner()));
    await R.reload(); await R.waitFor(`!!document.querySelector('[data-testid=maintenance-banner]')`, 11500); await sleep(2500);
    check("recruiter after reload: still closed", !(await R.popup()));

    console.log("\n=== Cancel, then a new schedule at a different time");
    await call("DELETE", "/admin/maintenance/schedule", null, admin);
    check("after cancel: banner disappears", await C.waitFor(`!document.querySelector('[data-testid=maintenance-banner]')`, 11500));
    check("…and no popup", !(await C.popup()));
    await call("POST", "/admin/maintenance/schedule", { amount: 7, unit: "minutes" }, admin);
    const second = (await row()).maintenanceScheduledAt.toISOString();
    check("new schedule has a different start time", second !== first, `${first} -> ${second}`);
    check("candidate: popup shows again for the new schedule", await C.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    check("recruiter: popup shows again too", await R.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    await C.ev("(document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), true");
    await sleep(300);
    check("Escape closes it (keydown fired in the page)", !(await C.popup()) && (await C.banner()));
    check("both start times are remembered separately", (await C.ev(`sessionStorage.getItem(${JSON.stringify(KEY + first)}) === '1' && sessionStorage.getItem(${JSON.stringify(KEY + second)}) === '1'`)));
    await C.reload(); await C.waitFor(`!!document.querySelector('[data-testid=maintenance-banner]')`, 11500); await sleep(3000);
    check("after reload: new schedule's popup stays closed", !(await C.popup()) && (await C.banner()));

    console.log("\n=== Per tab");
    const C2 = await tab(9451, false);
    await C2.go("/candidate/dashboard");
    check("a new tab (its own sessionStorage) shows the popup once", await C2.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    check("…while the first tab stays closed", !(await C.popup()));
    await C2.send("Page.bringToFront");
    await C2.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await C2.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await sleep(300);
    check("new tab: a real Escape key press closes it; banner stays", !(await C2.popup()) && (await C2.banner()));

    console.log("\n=== Popup open when maintenance starts");
    await call("DELETE", "/admin/maintenance/schedule", null, admin);
    await C.waitFor(`!document.querySelector('[data-testid=maintenance-banner]')`, 11500);
    await call("POST", "/admin/maintenance/schedule", { amount: 12, unit: "seconds" }, admin);
    check("popup up for a 12s schedule", await C.waitFor(`!!document.querySelector('[data-testid=maintenance-popup]')`, 11500));
    check("an open popup doesn't stop the sign-out: candidate lands on /maintenance", await C.waitFor(`location.pathname === '/maintenance'`, 20000), await C.path());
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin);
    const errs = [C, R, A, C2].flatMap((b) => b.errs);
    check("no uncaught page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { check("script error", false, e.stack); }
  finally {
    await resetMaintenance();
    console.log("\nmaintenance restored: off, nothing scheduled, no estimate");
    chromes.forEach((c) => c.kill());
    await prisma.$disconnect();
    console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
