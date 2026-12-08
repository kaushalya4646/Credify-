// Scheduled maintenance, end to end, against the running backend and app: the schedule API
// (boundaries of 10 seconds to 12 hours, validation, admin-only, one schedule at a time,
// cancelling), cancelling before the countdown ends, the automatic start locking people out
// exactly like turning maintenance on by hand, the backstop that starts it on the next request
// if its timer is lost, and in the browser: the admin's schedule form, countdown and cancel,
// the candidate's and recruiter's countdown banners, and both being sent to /maintenance when
// it starts. (Restarts mid-countdown are in maintenance-restart.test.js.)
// Takes about 2 minutes. Maintenance is always left off, with nothing scheduled.
// usage (backend + frontend running, local database): node tests/e2e/maintenance-schedule.test.js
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
  const r = await row();
  if (r.platformDisabled || r.maintenanceScheduledAt || r.maintenanceEstimatedEndAt) {
    await prisma.settings.update({ where: { id: "singleton" }, data: { platformDisabled: false, maintenanceScheduledAt: null, maintenanceEstimatedEndAt: null } });
    await sleep(6000);
  }
}

// ---- browsers ----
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
    countdown: (sel) => ev(`(() => { const t=document.querySelector(${JSON.stringify(sel)})?.textContent; if(!t) return null; const m=/(?:(\\d+)h )?(?:(\\d+)m )?(\\d+)s/.exec(t); return m ? (+(m[1]||0))*3600 + (+(m[2]||0))*60 + (+m[3]) : null; })()`),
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
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok && (await fetch(APP)).ok) break; } catch {} await sleep(500); }
    await resetMaintenance();
    const login = async (e) => (await call("POST", "/auth/login", { email: e, password: "test1234" }))[1].token;
    let admin = await login("admin@test.com");
    let cand = await login("candidate@test.com");
    const near = (d, seconds) => d && Math.abs(new Date(d).getTime() - Date.now() - seconds * 1000) < 3000;

    console.log("=== 1. Boundaries and validation (server)");
    for (const [amount, unit, secs] of [[10, "seconds", 10], [43200, "seconds", 43200], [720, "minutes", 43200], [12, "hours", 43200], [1, "minutes", 60]]) {
      const [s, b] = await call("POST", "/admin/maintenance/schedule", { amount, unit }, admin);
      check(`accepts ${amount} ${unit}`, s === 200 && near(b.maintenanceScheduledAt, secs) && b.platformDisabled === false, `${s} ${b?.maintenanceScheduledAt ?? b?.error}`);
      const [c] = await call("DELETE", "/admin/maintenance/schedule", null, admin);
      check(`  …and cancels it`, c === 200);
    }
    const bad = [[9, "seconds"], [43201, "seconds"], [721, "minutes"], [13, "hours"], [0, "minutes"], [-5, "minutes"], [1.5, "hours"], ["10", "seconds"], [null, "seconds"], [undefined, "minutes"], [10, "days"], [10, undefined]];
    for (const [amount, unit] of bad) {
      const [s, b] = await call("POST", "/admin/maintenance/schedule", { amount, unit }, admin);
      check(`rejects ${JSON.stringify(amount)} ${unit}`, s === 400, `${s} ${b?.error}`);
    }
    const r1 = await row();
    check("nothing was scheduled by the rejected requests", r1.maintenanceScheduledAt === null && r1.platformDisabled === false);
    check("candidate can't schedule (403)", (await call("POST", "/admin/maintenance/schedule", { amount: 1, unit: "hours" }, cand))[0] === 403);
    check("no token can't schedule (401)", (await call("POST", "/admin/maintenance/schedule", { amount: 1, unit: "hours" }))[0] === 401);
    check("cancel with nothing scheduled -> 409", (await call("DELETE", "/admin/maintenance/schedule", null, admin))[0] === 409);
    await call("POST", "/admin/maintenance/schedule", { amount: 1, unit: "hours" }, admin);
    const [d2, db2] = await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin);
    check("scheduling again while scheduled -> 409, first time kept", d2 === 409 && near((await row()).maintenanceScheduledAt, 3600), db2?.error);
    const [ss, st] = await call("GET", "/maintenance-status", null, cand);
    check("candidate status: scheduled, not active, with target and server time", ss === 200 && st.scheduled && !st.active && near(st.scheduledAt, 3600) && !!st.serverTime);
    await call("DELETE", "/admin/maintenance/schedule", null, admin);
    const [, st2] = await call("GET", "/maintenance-status", null, cand);
    check("after cancel: status shows nothing scheduled", st2.scheduled === false && st2.scheduledAt === null && st2.active === false);

    console.log("\n=== 2. Cancel before the timer ends");
    await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin);
    await sleep(3000);
    check("cancel 3s into a 10s countdown", (await call("DELETE", "/admin/maintenance/schedule", null, admin))[0] === 200);
    await sleep(9000);
    const r2 = await row();
    check("12s later: maintenance never turned on, nothing scheduled", r2.platformDisabled === false && r2.maintenanceScheduledAt === null);

    console.log("\n=== 3. Automatic start, and it locks out exactly like turning it on by hand");
    // Reference: what candidates get when an admin turns it on by hand (existing behaviour).
    await call("PUT", "/admin/settings", { platformDisabled: true }, admin);
    const manualMe = await call("GET", "/auth/me", null, cand);
    const manualLogin = await call("POST", "/auth/login", { email: "recruiter@test.com", password: "test1234" });
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin);
    await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin);
    await sleep(10800); // no requests meanwhile: the timer alone has to do it
    const r3 = await row();
    check("~10.8s later (no traffic): maintenance on, schedule cleared", r3.platformDisabled === true && r3.maintenanceScheduledAt === null);
    const autoMe = await call("GET", "/auth/me", null, cand);
    const autoLogin = await call("POST", "/auth/login", { email: "recruiter@test.com", password: "test1234" });
    check("signed-in candidate: same response as manual maintenance", JSON.stringify(autoMe) === JSON.stringify(manualMe) && autoMe[0] === 503 && autoMe[1].code === "PLATFORM_DISABLED", JSON.stringify(autoMe));
    check("recruiter sign-in: same response as manual maintenance", JSON.stringify(autoLogin) === JSON.stringify(manualLogin), JSON.stringify(autoLogin));
    check("candidate's status poll also gets PLATFORM_DISABLED (signs them out)", (await call("GET", "/maintenance-status", null, cand))[1]?.code === "PLATFORM_DISABLED");
    const [as, ast] = await call("GET", "/maintenance-status", null, admin);
    check("admin not affected: status says active", as === 200 && ast.active === true && ast.scheduled === false);
    const [cx, cxb] = await call("DELETE", "/admin/maintenance/schedule", null, admin);
    check("cancel after it started -> 409 with a pointer to turning it off", cx === 409 && /already started/.test(cxb.error), cxb?.error);
    check("scheduling while it's on -> 409", (await call("POST", "/admin/maintenance/schedule", { amount: 1, unit: "hours" }, admin))[0] === 409);
    const [off] = await call("PUT", "/admin/settings", { platformDisabled: false }, admin);
    cand = await login("candidate@test.com");
    check("turning it off works as before; candidate can sign in again", off === 200 && !!cand);

    console.log("\n=== 6. Backstop: due but the timer is gone");
    // Simulate a lost timer: write a past time straight into the database.
    await prisma.settings.update({ where: { id: "singleton" }, data: { maintenanceScheduledAt: new Date(Date.now() - 1000) } });
    await sleep(5200); // let the settings cache expire
    const back = await call("GET", "/auth/me", null, cand);
    check("next request starts it and is refused as maintenance", back[0] === 503 && (await row()).platformDisabled === true, String(back[0]));
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin);
    cand = await login("candidate@test.com");

    console.log("\n=== 7. In the browser: admin, candidate and recruiter");
    const A = await browser(9421, "chrome-maint-admin"), C = await browser(9422, "chrome-maint-cand"), R = await browser(9423, "chrome-maint-rec");
    check("admin signed in", await A.login("admin@test.com"));
    check("candidate signed in", await C.login("candidate@test.com"));
    check("recruiter signed in", await R.login("recruiter@test.com"));
    await A.go("/admin/settings");
    check("admin, off: schedule form shown", await A.waitFor(`!!document.querySelector('[data-testid=maintenance-schedule-form]')`));
    check("admin, off: no maintenance banners", !(await A.ev(`!!document.querySelector('[data-testid=maintenance-scheduled-banner],[data-testid=maintenance-on-banner]')`)));
    check("candidate, off: no countdown banner", !(await C.ev(`!!document.querySelector('[data-testid=maintenance-banner]')`)));
    for (const [amount, unit, why] of [["9", "seconds", "9 seconds"], ["13", "hours", "13 hours"], ["721", "minutes", "721 minutes"], ["1.5", "hours", "1.5 hours"], ["0", "minutes", "0"], ["", "minutes", "empty"]]) {
      await A.setVal("#maintenanceDelay", amount); await A.setVal("#maintenanceDelayUnit", unit); await A.clickText("Schedule maintenance");
      await sleep(300);
      const msg = await A.ev(`document.querySelector('[data-testid=maintenance-schedule-form] [role=alert]')?.textContent || ''`);
      check(`admin form rejects ${why}`, /between 10 seconds and 12 hours|whole number greater than 0/.test(msg) && (await row()).maintenanceScheduledAt === null, msg);
    }
    await A.setVal("#maintenanceDelay", "40"); await A.setVal("#maintenanceDelayUnit", "seconds"); await A.clickText("Schedule maintenance");
    check("admin, scheduled: countdown + cancel button + banner", await A.waitFor(`!!document.querySelector('[data-testid=admin-maintenance-countdown]') && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Cancel scheduled maintenance') && !!document.querySelector('[data-testid=maintenance-scheduled-banner]')`, 4000));
    const a1 = await A.countdown("[data-testid=admin-maintenance-countdown]"); await sleep(3000); const a2 = await A.countdown("[data-testid=admin-maintenance-countdown]");
    check("admin countdown ticks down live", a1 && a2 && a1 - a2 >= 2 && a1 - a2 <= 4, `${a1}s -> ${a2}s`);
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) {
      const shown = await B.waitFor(`!!document.querySelector('[data-testid=maintenance-countdown]')`, 11500);
      check(`${who}: countdown banner appears within one poll (10s)`, !!shown);
      const c1 = await B.countdown("[data-testid=maintenance-countdown]"); await sleep(3000); const c2 = await B.countdown("[data-testid=maintenance-countdown]");
      const truth = Math.round(((await row()).maintenanceScheduledAt.getTime() - Date.now()) / 1000);
      check(`${who}: countdown ticks every second between polls`, c1 - c2 >= 2 && c1 - c2 <= 4, `${c1}s -> ${c2}s`);
      check(`${who}: countdown matches the stored start time`, Math.abs(c2 - truth) <= 2, `shows ${c2}s, actual ${truth}s`);
    }
    await A.clickText("Cancel scheduled maintenance");
    check("admin, after cancel: back to the form, with a message", await A.waitFor(`!!document.querySelector('[data-testid=maintenance-schedule-form]') && /Scheduled maintenance cancelled/.test(document.body.innerText)`, 4000));
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) {
      check(`${who}: banner disappears within one poll after cancel`, await B.waitFor(`!document.querySelector('[data-testid=maintenance-banner]')`, 11500));
      check(`${who}: still signed in`, (await B.path()).endsWith("/dashboard"));
    }
    check("cancelled: maintenance never went on", (await row()).platformDisabled === false);

    await A.setVal("#maintenanceDelay", "20"); await A.setVal("#maintenanceDelayUnit", "seconds"); await A.clickText("Schedule maintenance");
    await A.waitFor(`!!document.querySelector('[data-testid=admin-maintenance-countdown]')`, 4000);
    const due = (await row()).maintenanceScheduledAt.getTime();
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) check(`${who}: banner back for the new schedule`, await B.waitFor(`!!document.querySelector('[data-testid=maintenance-countdown]')`, 11500));
    await sleep(Math.max(0, due - Date.now()));
    for (const [who, B] of [["candidate", C], ["recruiter", R]]) {
      // Changed by the maintenance-page feature: /maintenance instead of the login page.
      const out = await B.waitFor(`location.pathname === '/maintenance'`, 6000);
      check(`${who}: signed out to the maintenance page when it starts`, !!out, `${((Date.now() - due) / 1000).toFixed(1)}s after the time`);
      check(`${who}: told it's maintenance`, await B.waitFor(`/Credify is currently under maintenance/.test(document.body.innerText)`, 4000), (await B.text()).slice(0, 160).replace(/\s+/g, " "));
      check(`${who}: session gone`, !(await B.ev(`localStorage.getItem('credify_token')`)));
    }
    check("admin page switches to 'on' by itself", await A.waitFor(`!!document.querySelector('[data-testid=maintenance-on-banner]') && /Scheduled maintenance has started/.test(document.body.innerText) && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Turn off maintenance mode')`, 6000));
    check("admin still signed in", (await A.path()) === "/admin/settings");
    await C.go("/login"); await C.waitFor(`!!document.getElementById('email')`);
    await C.setVal("#email", "candidate@test.com"); await C.setVal("#password", "test1234"); await C.clickText("Log in");
    check("candidate can't sign in during maintenance (sent to the maintenance page)", await C.waitFor(`location.pathname === '/maintenance' && /under maintenance/i.test(document.body.innerText)`) && !(await C.ev(`localStorage.getItem('credify_token')`)));
    await A.clickText("Turn off maintenance mode"); await sleep(200);
    check("turning it off asks for confirmation first (still on)", /Turn off maintenance mode\?/.test(await A.text()) && (await row()).platformDisabled === true);
    await A.clickText("Cancel"); await sleep(200);
    check("cancelling the confirmation leaves it on", (await row()).platformDisabled === true && (await A.ev(`!!document.querySelector('[data-testid=maintenance-on-banner]') && !/Turn off maintenance mode\\?/.test(document.body.innerText)`)));
    await A.clickText("Turn off maintenance mode"); await sleep(200); await A.clickText("Yes, turn off maintenance mode");
    check("admin turns it off as before -> back to the schedule form", await A.waitFor(`/Maintenance mode is off/.test(document.body.innerText) && !!document.querySelector('[data-testid=maintenance-schedule-form]')`, 4000));
    check("candidate can sign in again", await C.login("candidate@test.com"));
    check("candidate: no banner when nothing is scheduled", !(await C.ev(`!!document.querySelector('[data-testid=maintenance-banner]')`)));
    const errs = [...A.errs, ...C.errs, ...R.errs];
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
