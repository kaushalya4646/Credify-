// The maintenance page and its optional "estimated back online" time: the estimate API
// (validation, who may set it, scheduled vs on), the admin controls on System Settings,
// signed-in candidates and recruiters sent to /maintenance when it starts, the live countdown,
// "back online shortly" once it passes, clearing it, sign-in attempts and anonymous visitors
// during maintenance, and the page switching to "back online" when it's turned off.
// Admin, candidate and recruiter each get their own browser. Takes about 3 minutes (it waits
// for real countdowns). Maintenance is always left off, with nothing scheduled.
// usage (backend + frontend running, local database): node tests/e2e/maintenance-page.test.js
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
const near = (d, seconds, slack = 3000) => !!d && Math.abs(new Date(d).getTime() - Date.now() - seconds * 1000) < slack;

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
async function browser(port, profile) {
  chromes.push(spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(OUT, profile)}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" }));
  let t; for (let i = 0; i < 40 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} if (!t) await sleep(250); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  const send = (m, p = {}) => new Promise((r, j) => { const i = ++id; const t = setTimeout(() => { pend.delete(i); j(new Error(`browser call ${m} timed out`)); }, 30000); pend.set(i, (v) => { clearTimeout(t); r(v); }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]); });
  await send("Page.enable"); await send("Runtime.enable");
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const b = {
    errs, ev,
    go: async (u) => { await send("Page.navigate", { url: APP + u }); await sleep(1500); },
    waitFor: async (expr, ms = 10000) => { for (let i = 0; i < ms / 200; i++) { const v = await ev(expr); if (v) return v; await sleep(200); } return null; },
    setVal: (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true})); return true; })()`),
    clickText: (txt) => ev(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true; })()`),
    text: () => ev(`document.body.innerText`),
    path: () => ev(`location.pathname`),
    secs: (sel) => ev(`(() => { const t=document.querySelector(${JSON.stringify(sel)})?.textContent; if(!t) return null; const m=/(?:(\\d+)h )?(?:(\\d+)m)?\\s*(?:(\\d+)s)?/.exec(t.trim()); return m ? (+(m[1]||0))*3600 + (+(m[2]||0))*60 + (+(m[3]||0)) : null; })()`),
    estText: () => ev(`document.querySelector('[data-testid=maintenance-estimate]')?.textContent?.replace(/\\s+/g,' ').trim() ?? null`),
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

(async () => {
  const before = await row();
  try {
    await waitForServers();
    await resetMaintenance();
    const login = async (e) => (await call("POST", "/auth/login", { email: e, password: "test1234" }))[1].token;
    const admin = await login("admin@test.com");
    let cand = await login("candidate@test.com");
    const setEst = (amount, unit, tok = admin) => call("PUT", "/admin/maintenance/estimated-end", { amount, unit }, tok);
    const clearEst = (tok = admin) => call("DELETE", "/admin/maintenance/estimated-end", null, tok);

    console.log("=== 1. Estimate while maintenance is off / scheduled (API)");
    const [o1, ob1] = await setEst(1, "hours");
    check("off: setting an estimate -> 409", o1 === 409, ob1?.error);
    await call("POST", "/admin/maintenance/schedule", { amount: 1, unit: "hours" }, admin);
    const [s1, sb1] = await setEst(2, "hours");
    check("scheduled: set 2 hours", s1 === 200 && near(sb1.maintenanceEstimatedEndAt, 7200), `${s1} ${sb1?.maintenanceEstimatedEndAt}`);
    const [, anon1] = await call("GET", "/maintenance-status");
    check("status without signing in: works, includes the estimate", anon1.scheduled === true && near(anon1.estimatedEndAt, 7200) && anon1.active === false);
    const [s2, sb2] = await setEst(90, "minutes");
    check("scheduled: change it to 90 minutes", s2 === 200 && near(sb2.maintenanceEstimatedEndAt, 5400));
    const [s3, sb3] = await setEst(30, "minutes");
    check("scheduled: an end before the start (30 min < 1 h) -> 400", s3 === 400 && near((await row()).maintenanceEstimatedEndAt, 5400), sb3?.error);
    const [c1, cb1] = await clearEst();
    check("scheduled: clear it", c1 === 200 && cb1.maintenanceEstimatedEndAt === null && !!cb1.maintenanceScheduledAt);
    check("clearing again is fine (200)", (await clearEst())[0] === 200);
    const bad = [[0, "minutes"], [-1, "hours"], [-30, "seconds"], [1.5, "hours"], ["5", "minutes"], ["abc", "minutes"], [null, "hours"], [undefined, "hours"], [5, "days"], [5, undefined], [5, ""], [1e20, "hours"], [9007199254740991, "hours"]];
    for (const [amount, unit] of bad) {
      const [s, b] = await setEst(amount, unit);
      check(`rejects ${JSON.stringify(amount)} ${JSON.stringify(unit)}`, s === 400, `${s} ${b?.error}`);
    }
    check("nothing saved by the rejected requests", (await row()).maintenanceEstimatedEndAt === null);
    const [big, bigb] = await setEst(10000, "hours");
    check("no upper limit: 10000 hours accepted", big === 200 && near(bigb.maintenanceEstimatedEndAt, 36000000), bigb?.maintenanceEstimatedEndAt);
    check("candidate can't set it (403)", (await setEst(1, "hours", cand))[0] === 403);
    check("candidate can't clear it (403)", (await clearEst(cand))[0] === 403);
    check("no token can't set it (401)", (await call("PUT", "/admin/maintenance/estimated-end", { amount: 1, unit: "hours" }))[0] === 401);
    await setEst(2, "hours");
    await call("DELETE", "/admin/maintenance/schedule", null, admin);
    const r1 = await row();
    check("cancelling the schedule also clears the estimate", r1.maintenanceScheduledAt === null && r1.maintenanceEstimatedEndAt === null && r1.platformDisabled === false);

    console.log("\n=== 2. Estimate while maintenance is on (API)");
    await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin);
    await setEst(1, "hours");
    await sleep(11000);
    const r2 = await row();
    check("scheduled start happened; the estimate carried over", r2.platformDisabled === true && near(r2.maintenanceEstimatedEndAt, 3600 - 11));
    const [a1, ab1] = await setEst(5, "minutes");
    check("on: change it to 5 minutes (earlier than before is fine now)", a1 === 200 && near(ab1.maintenanceEstimatedEndAt, 300));
    check("on: clear it", (await clearEst())[1]?.maintenanceEstimatedEndAt === null);
    const [a3, ab3] = await setEst(20, "seconds");
    check("on: set 20 seconds", a3 === 200 && near(ab3.maintenanceEstimatedEndAt, 20));
    const [, anon2] = await call("GET", "/maintenance-status");
    check("status without signing in during maintenance: active + estimate", anon2.active === true && near(anon2.estimatedEndAt, 20));
    const [cs] = await call("GET", "/maintenance-status", null, cand);
    check("status with a candidate session during maintenance: still 503 (signs them out)", cs === 503);
    await sleep(22000);
    const r3 = await row();
    check("estimate passed: maintenance is still on and the estimate is untouched", r3.platformDisabled === true && !!r3.maintenanceEstimatedEndAt && r3.maintenanceEstimatedEndAt < new Date());
    check("…and candidates are still locked out", (await call("POST", "/auth/login", { email: "candidate@test.com", password: "test1234" }))[0] === 503);
    const [offS] = await call("PUT", "/admin/settings", { platformDisabled: false }, admin);
    const r4 = await row();
    check("turning maintenance off (manually) clears the estimate", offS === 200 && r4.platformDisabled === false && r4.maintenanceEstimatedEndAt === null);
    cand = await login("candidate@test.com");

    console.log("\n=== 3. In the browser");
    const A = await browser(9431, "chrome-est-admin"), C = await browser(9432, "chrome-est-cand"), R = await browser(9433, "chrome-est-rec");
    const V = R; // by then the recruiter is signed out: an anonymous visitor
    check("admin, candidate and recruiter signed in", (await A.login("admin@test.com")) && (await C.login("candidate@test.com")) && (await R.login("recruiter@test.com")));
    await A.go("/admin/settings");
    await A.waitFor(`!!document.querySelector('[data-testid=maintenance-schedule-form]')`);
    check("admin, off: no estimate controls", !(await A.ev(`!!document.querySelector('[data-testid=maintenance-estimate-form]')`)));
    await A.setVal("#maintenanceDelay", "40"); await A.setVal("#maintenanceDelayUnit", "seconds"); await A.clickText("Schedule maintenance");
    check("admin, scheduled: estimate controls with 'No estimate set'", await A.waitFor(`/No estimate set/.test(document.querySelector('[data-testid=admin-estimate-current]')?.textContent || '')`, 4000));
    for (const [amount, unit, why] of [["0", "hours", "0"], ["-3", "hours", "-3"], ["1.5", "hours", "1.5"], ["", "hours", "empty"], ["abc", "minutes", "non-numeric"]]) {
      await A.setVal("#maintenanceEstimate", amount); await A.setVal("#maintenanceEstimateUnit", unit); await A.clickText("Set estimate");
      await sleep(300);
      const msg = await A.ev(`document.querySelector('[data-testid=maintenance-estimate-form] [role=alert]')?.textContent || ''`);
      check(`admin form rejects ${why}`, /whole number greater than 0/.test(msg) && (await row()).maintenanceEstimatedEndAt === null, msg);
    }
    await A.setVal("#maintenanceEstimate", "2"); await A.setVal("#maintenanceEstimateUnit", "hours"); await A.clickText("Set estimate");
    check("admin sets 2 hours: shown as current, buttons switch to Update/Clear", await A.waitFor(`/back online around/.test(document.querySelector('[data-testid=admin-estimate-current]')?.textContent || '') && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Update estimate') && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Clear estimate')`, 4000));
    check("admin, scheduled banner mentions the estimate", /Estimated back online around/.test(await A.ev(`document.querySelector('[data-testid=maintenance-scheduled-banner]')?.textContent || ''`)));
    check("stored: about 2 hours from now", near((await row()).maintenanceEstimatedEndAt, 7200, 5000));
    check("candidate's countdown banner says when it's expected back", await C.waitFor(`/Expected back by/.test(document.querySelector('[data-testid=maintenance-banner]')?.textContent || '')`, 11500));
    const due = (await row()).maintenanceScheduledAt.getTime();
    await sleep(Math.max(0, due - Date.now()));
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) {
      check(`${who}: sent to /maintenance (not the login page) when it starts`, await B.waitFor(`location.pathname === '/maintenance'`, 6000), await B.path());
      check(`${who}: maintenance page, no login form`, await B.waitFor(`/Credify is currently under maintenance/.test(document.body.innerText)`, 4000) && (await B.ev(`document.querySelectorAll('form, input, #email, #password').length`)) === 0);
      check(`${who}: shows the estimate in hours and minutes (about 2h)`, await B.waitFor(`/Back online in approximately (2h 00m|1h 59m)/.test(document.querySelector('[data-testid=maintenance-estimate]')?.textContent || '')`, 6000), await B.estText());
    }
    check("admin, on: estimate controls still there, with Turn off", await A.waitFor(`!!document.querySelector('[data-testid=maintenance-on-banner]') && !!document.querySelector('[data-testid=maintenance-estimate-form]') && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Turn off maintenance mode')`, 6000));

    await A.setVal("#maintenanceEstimate", "30"); await A.setVal("#maintenanceEstimateUnit", "seconds"); await A.clickText("Update estimate");
    await A.waitFor(`/Estimate updated/.test(document.body.innerText)`, 4000);
    const endAt = (await row()).maintenanceEstimatedEndAt.getTime();
    check("candidate page picks up the change within one poll (10s)", await C.waitFor(`/Back online in approximately \\d+s/.test(document.querySelector('[data-testid=maintenance-estimate]')?.textContent || '')`, 11500), await C.estText());
    const e1 = await C.secs("[data-testid=maintenance-estimate-countdown]"); await sleep(3000); const e2 = await C.secs("[data-testid=maintenance-estimate-countdown]");
    check("countdown ticks every second", e1 - e2 >= 2 && e1 - e2 <= 4, `${e1}s -> ${e2}s`);
    check("countdown matches the stored time", Math.abs(e2 - Math.round((endAt - Date.now()) / 1000)) <= 2, `shows ${e2}s`);
    await sleep(Math.max(0, endAt - Date.now()) + 1500);
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) {
      check(`${who}: at zero -> "We'll be back online shortly." (no 0s/negative, not gone)`, (await B.estText()) === "We'll be back online shortly.", await B.estText());
    }
    await sleep(11000); // a full poll later
    check("still 'shortly' a poll later; still on the maintenance page", (await C.estText()) === "We'll be back online shortly." && (await C.path()) === "/maintenance");
    check("maintenance NOT turned off by the estimate passing", (await row()).platformDisabled === true);
    check("admin sees that the estimate has passed", /has passed/.test(await A.ev(`document.querySelector('[data-testid=admin-estimate-current]')?.textContent || ''`)));

    await A.clickText("Clear estimate");
    check("admin clears it -> 'No estimate set'", await A.waitFor(`/No estimate set/.test(document.querySelector('[data-testid=admin-estimate-current]')?.textContent || '')`, 4000));
    check("maintenance page: no timer at all after clearing (within a poll)", await C.waitFor(`!document.querySelector('[data-testid=maintenance-estimate]')`, 11500) && /Credify is currently under maintenance/.test(await C.text()));
    await A.setVal("#maintenanceEstimate", "1"); await A.setVal("#maintenanceEstimateUnit", "hours"); await A.clickText("Set estimate");
    check("set again (1 hour) -> page shows about 1h 00m / 59m", await C.waitFor(`/Back online in approximately (1h 00m|59m)/.test(document.querySelector('[data-testid=maintenance-estimate]')?.textContent || '')`, 11500), await C.estText());

    await R.go("/login"); await R.waitFor(`!!document.getElementById('email')`);
    await R.setVal("#email", "recruiter@test.com"); await R.setVal("#password", "test1234"); await R.clickText("Log in");
    check("recruiter trying to log in during maintenance -> maintenance page", await R.waitFor(`location.pathname === '/maintenance'`, 5000) && !(await R.ev(`localStorage.getItem('credify_token')`)));
    await V.ev(`localStorage.clear(); true`); await V.go("/maintenance");
    check("anonymous visitor: maintenance page with the estimate", await V.waitFor(`/under maintenance/.test(document.body.innerText) && !!document.querySelector('[data-testid=maintenance-estimate]')`, 6000));
    check("maintenance page links admins to sign in", await V.ev(`!!document.querySelector('a[href="/login"]')`));

    await A.clickText("Turn off maintenance mode"); await A.clickText("Yes, turn off maintenance mode");
    check("admin turns it off (as before)", await A.waitFor(`/Maintenance mode is off/.test(document.body.innerText) && !!document.querySelector('[data-testid=maintenance-schedule-form]')`, 4000));
    check("estimate cleared with it", (await row()).maintenanceEstimatedEndAt === null);
    check("maintenance page switches to 'back online' within a poll", await C.waitFor(`/Credify is back online/.test(document.body.innerText) && !!document.querySelector('a[href="/login"]')`, 11500));
    check("candidate can log in again", await C.login("candidate@test.com"));
    const errs = [A, C, R].flatMap((b) => b.errs);
    check("no uncaught page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { check("script error", false, e.stack); }
  finally {
    await resetMaintenance();
    console.log(`\nmaintenance restored: off, nothing scheduled, no estimate`);
    chromes.forEach((c) => c.kill());
    await prisma.$disconnect();
    console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
