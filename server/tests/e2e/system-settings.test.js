// System Settings: API enforcement of each wired platform setting (registration, assessment
// limits, randomizing, attempts, session timeout, recommendations, matching, maintenance mode)
// + the admin page in headless Chrome (saving, scheduled maintenance, data cleanup).
// Settings are restored to their starting values and all "[reg]" data removed afterwards.
// usage (backend + frontend running, local database): node tests/e2e/system-settings.test.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const TAG = "[reg]";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`); };
async function call(method, p, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(API + p, { method, headers, body: body && JSON.stringify(body) });
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return [r.status, d];
}
const login = (email) => call("POST", "/auth/login", null, { email, password: "test1234" });

(async () => {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok) break; } catch {} await sleep(500); }
  const admin = (await login("admin@test.com"))[1];
  const created = { users: [], skills: [], assessments: [] };
  let original, chrome;
  const put = (body) => call("PUT", "/admin/settings", admin.token, body);
  try {
    let cand = (await login("candidate@test.com"))[1];
    const rec = (await login("recruiter@test.com"))[1];

    console.log("=== Settings API");
    const [gs, s0] = await call("GET", "/admin/settings", admin.token);
    original = s0;
    const row = await prisma.settings.findMany();
    check("GET returns the single seeded row", gs === 200 && row.length === 1 && row[0].id === "singleton" && s0.platformName === row[0].platformName, `maxAttempts ${s0.maxAttempts}, passing ${s0.defaultPassingScore}, session ${s0.sessionTimeoutMinutes}m`);
    check("Non-admin GET/PUT -> 403", (await call("GET", "/admin/settings", cand.token))[0] === 403 && (await call("PUT", "/admin/settings", rec.token, { maxAttempts: 9 }))[0] === 403);
    const bad = await Promise.all([put({ maxAttempts: 0 }), put({ allowRegistration: "no" }), put({ verificationBadgeMode: "Maybe" }), put({}), put({ defaultPassingScore: 101 })]);
    check("Invalid values -> 400 and nothing saved", bad.every(([s]) => s === 400) && (await prisma.settings.findUnique({ where: { id: "singleton" } })).maxAttempts === s0.maxAttempts, bad.map(([, d]) => d.error).join(" | "));
    const [ps, pd] = await put({ platformDescription: `${TAG} desc` });
    check("PUT updates only provided fields", ps === 200 && pd.platformDescription === `${TAG} desc` && pd.maxAttempts === s0.maxAttempts);

    console.log("\n=== 1-2 Registration");
    const reg = async (n, role) => {
      const email = `zz-reg-set-${n}@test.com`;
      const r = await call("POST", "/auth/register", null, { email, password: "test1234", name: `zz Set ${n}`, role });
      const u = await prisma.user.findUnique({ where: { email } }); if (u) created.users.push(u.id); return [r, u];
    };
    await put({ allowRegistration: false });
    let [[s1, d1], u1] = await reg(1, "CANDIDATE");
    let [[s2], u2] = await reg(2, "RECRUITER");
    check("allowRegistration off: candidate AND recruiter signups rejected, no user created", s1 === 403 && s2 === 403 && !u1 && !u2, d1.error);
    await put({ allowRegistration: true });
    [[s1], u1] = await reg(3, "CANDIDATE");
    check("allowRegistration back on: candidate signup works", s1 === 201 && u1);
    await put({ allowRecruiterRegistration: false });
    const [[s3, d3], u3] = await reg(4, "RECRUITER");
    const [[s4], u4] = await reg(5, "CANDIDATE");
    check("allowRecruiterRegistration off: recruiter rejected, candidate still allowed", s3 === 403 && !u3 && s4 === 201 && u4, d3.error);
    await put({ allowRecruiterRegistration: true });

    console.log("\n=== 3, 5 Assessment duration + default passing score");
    const [, skill] = await call("POST", "/skills", admin.token, { name: `${TAG} Settings skill`, category: "Backend", status: "Active" });
    created.skills.push(skill.id);
    await put({ maxAssessmentDurationMinutes: 60, defaultPassingScore: 65 });
    const base = { skillId: skill.id, title: `${TAG} Settings test`, difficulty: "Beginner", type: "MCQ" };
    const [c1, d1c] = await call("POST", "/assessments", admin.token, { ...base, durationMinutes: 61 });
    if (d1c?.id) created.assessments.push(d1c.id);
    const [c2, a] = await call("POST", "/assessments", admin.token, { ...base, durationMinutes: 60 });
    created.assessments.push(a.id);
    check("Create with duration over the max -> 400; at the max -> 201", c1 === 400 && c2 === 201, d1c.error);
    check("No passingScore given -> uses defaultPassingScore (65)", a.passingScore === 65);
    const [, a2] = await call("POST", "/assessments", admin.token, { ...base, title: `${TAG} explicit`, passingScore: 40 });
    created.assessments.push(a2.id);
    check("Explicit passingScore still wins", a2.passingScore === 40);
    const [u1s, u1d] = await call("PUT", `/assessments/${a.id}`, admin.token, { durationMinutes: 90 });
    const [u2s] = await call("PUT", `/assessments/${a.id}`, admin.token, { durationMinutes: 45 });
    check("Update with duration over the max -> 400; within -> 200", u1s === 400 && u2s === 200, u1d.error);
    await put({ maxAssessmentDurationMinutes: s0.maxAssessmentDurationMinutes, defaultPassingScore: s0.defaultPassingScore });

    // 8 MCQ questions, then publish
    const qIds = [];
    for (let i = 1; i <= 8; i++) {
      const q = await prisma.assessmentQuestion.create({ data: { assessmentId: a.id, questionText: `Q${i}`, type: "MCQ", options: ["right", "wrong"], correctAnswer: "right", position: i } });
      qIds.push(q.id);
    }
    await call("PUT", `/assessments/${a.id}`, admin.token, { status: "Active" });

    console.log("\n=== 6 Randomize questions");
    const order = async (token) => (await call("GET", `/assessments/${a.id}`, token))[1].questions.map((q) => q.questionText).join(",");
    const stable = "Q1,Q2,Q3,Q4,Q5,Q6,Q7,Q8";
    await put({ randomizeQuestions: true });
    const orders = []; for (let i = 0; i < 5; i++) orders.push(await order(cand.token));
    check("On: candidate order varies between fetches", new Set(orders).size > 1 && orders.some((o) => o !== stable), orders.slice(0, 3).join(" / "));
    check("On: admin (editor) still sees stored order", (await order(admin.token)) === stable);
    await put({ randomizeQuestions: false });
    const off = []; for (let i = 0; i < 3; i++) off.push(await order(cand.token));
    check("Off: back to stable position order", off.every((o) => o === stable));

    console.log("\n=== 4 Max attempts");
    const answers = qIds.map((questionId) => ({ questionId, answer: "right" }));
    await put({ maxAttempts: 1 });
    const [t1] = await call("POST", `/assessments/${a.id}/attempts`, cand.token, { answers });
    const [t2, t2d] = await call("POST", `/assessments/${a.id}/attempts`, cand.token, { answers });
    const count1 = await prisma.assessmentAttempt.count({ where: { assessmentId: a.id } });
    check("maxAttempts 1: first attempt 201, second rejected (403), nothing stored", t1 === 201 && t2 === 403 && count1 === 1, `${t2d.error} [${t2d.code}]`);
    await put({ maxAttempts: s0.maxAttempts });
    const [t3] = await call("POST", `/assessments/${a.id}/attempts`, cand.token, { answers });
    check(`maxAttempts back to ${s0.maxAttempts}: a second attempt is allowed`, t3 === 201);

    console.log("\n=== 7 Session timeout");
    await put({ sessionTimeoutMinutes: 30 });
    const tok = (await login("candidate@test.com"))[1].token;
    const p = JSON.parse(Buffer.from(tok.split(".")[1], "base64url"));
    check("Token issued at login expires after sessionTimeoutMinutes (30)", p.exp - p.iat === 30 * 60, `exp-iat=${p.exp - p.iat}s`);
    await put({ sessionTimeoutMinutes: s0.sessionTimeoutMinutes });
    const p2 = JSON.parse(Buffer.from((await login("candidate@test.com"))[1].token.split(".")[1], "base64url"));
    check(`Back to ${s0.sessionTimeoutMinutes}m`, p2.exp - p2.iat === s0.sessionTimeoutMinutes * 60);

    console.log("\n=== 8 Skill recommendations");
    await put({ skillRecommendations: false });
    const pub = (await call("GET", "/settings/public", cand.token))[1];
    check("Public flags reflect the setting (consumed by the Assessments page)", pub.skillRecommendations === false && pub.candidateMatching === true && !("maxAttempts" in pub), JSON.stringify(pub));
    await put({ skillRecommendations: true });

    console.log("\n=== 9 Candidate matching");
    await put({ candidateMatching: false });
    const [, list] = await call("GET", "/recruiter/candidates", rec.token);
    const one = list.candidates ? list.candidates : list;
    const arr = Array.isArray(one) ? one : [];
    const [, prof] = await call("GET", `/recruiter/candidates/${arr[0]?.id}`, rec.token);
    check("Off: search results and profile have no 'match' field", arr.length > 0 && arr.every((c) => !("match" in c)) && prof && !("match" in prof), `${arr.length} candidates`);
    await put({ candidateMatching: true });
    const arr2 = (await call("GET", "/recruiter/candidates", rec.token))[1];
    const list2 = Array.isArray(arr2) ? arr2 : arr2.candidates;
    check("On again: 'match' is back", list2.every((c) => "match" in c));

    console.log("\n=== 10 Platform disabled");
    await put({ platformDisabled: true });
    const [l1, l1d] = await login("candidate@test.com");
    const [l2] = await login("recruiter@test.com");
    const [l3] = await login("admin@test.com");
    const [old] = await call("GET", "/assessments", cand.token);
    const [adm] = await call("GET", "/admin/settings", admin.token);
    check("On: candidate + recruiter login rejected with maintenance message; admin login works", l1 === 503 && l2 === 503 && l3 === 200, `${l1d.error} [${l1d.code}]`);
    check("On: an already signed-in candidate token is cut off too; admin API still works", old === 503 && adm === 200);
    await put({ platformDisabled: false });
    const [l4, l4d] = await login("candidate@test.com");
    check("Off: candidate login works again", l4 === 200);
    cand = l4d;

    // ---------- Page ----------
    console.log("\n=== Admin page");
    chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9356", `--user-data-dir=${path.join(OUT, "chrome-profile-settings")}`, "--window-size=1500,1300", "--no-first-run", "about:blank"], { stdio: "ignore" });
    let target; for (let i = 0; i < 40 && !target; i++) { try { target = (await (await fetch("http://127.0.0.1:9356/json/list")).json()).find((x) => x.type === "page"); } catch {} if (!target) await sleep(250); }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
    let id = 0; const pend = new Map(); const errs = [];
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]); if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errs.push(m.params.args.map((x) => x.value ?? x.description).join(" ").split("\n")[0]); });
    const ev = async (x) => (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
    const go = async (url) => { await send("Page.navigate", { url }); await sleep(2000); };
    const shot = (n) => send("Page.captureScreenshot", { format: "png" }).then((r) => fs.writeFileSync(path.join(OUT, n), Buffer.from(r.result.data, "base64")));
    const clickBtn = (text) => ev(`(() => { const b=[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}); if(!b) return false; b.click(); return true; })()`);
    const setVal = (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); const proto = el.tagName==='SELECT'?HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true})); return true; })()`);
    const val = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).value`);
    const sw = (label) => ev(`document.querySelector('[role=switch][aria-label="${label}"]').getAttribute('aria-checked')`);
    const mainText = () => ev("document.querySelector('main').innerText");
    await send("Page.enable"); await send("Runtime.enable");
    await go(APP + "/");
    await ev(`localStorage.setItem("credify_token", ${JSON.stringify(admin.token)}); localStorage.setItem("credify_user", ${JSON.stringify(JSON.stringify(admin.user))}); true`);
    await go(APP + "/admin/settings");
    const cur = (await call("GET", "/admin/settings", admin.token))[1];
    const dash = (await call("GET", "/admin/dashboard", admin.token))[1];
    const shown = { name: await val("#platformName"), desc: await val("#platformDescription"), attempts: await val("#maxAttempts"), pass: await val("#defaultPassingScore"), dur: await val("#maxDuration"), session: await val("#sessionTimeout"), reg: await sw("Allow new registration"), rand: await sw("Randomize questions") };
    check("Page shows the real saved values", shown.name === cur.platformName && shown.desc === `${TAG} desc` && shown.attempts === String(cur.maxAttempts) && shown.pass === String(cur.defaultPassingScore) && shown.session === String(cur.sessionTimeoutMinutes) && shown.reg === String(cur.allowRegistration) && shown.rand === String(cur.randomizeQuestions), JSON.stringify(shown));
    const mt = (await mainText()).replace(/\n+/g, "\n"); // count and label are separate paragraphs (a blank line between)
    check("Quick metrics: real candidate + recruiter counts, placeholder gone", mt.includes(`${dash.candidatesCount}\nCandidates`) && mt.includes(`${dash.recruitersCount}\nRecruiters`) && !mt.includes("chart renders here"), `candidates ${dash.candidatesCount}, recruiters ${dash.recruitersCount}`);
    await shot("settings-default.png");

    // Reset changes
    await setVal("#maxAttempts", "7");
    await ev(`document.querySelector('[role=switch][aria-label="Enable candidate matching"]').click(); true`); await sleep(200);
    const dirtyNote = (await mainText()).includes("You have unsaved changes.");
    await clickBtn("Reset changes"); await sleep(300);
    check("Reset changes discards edits back to the saved values (no reload, nothing saved)", dirtyNote && (await val("#maxAttempts")) === String(cur.maxAttempts) && (await sw("Enable candidate matching")) === "true" && (await prisma.settings.findUnique({ where: { id: "singleton" } })).maxAttempts === cur.maxAttempts);

    // Save changes
    await setVal("#maxAttempts", "5");
    await setVal("#sessionTimeout", "60");
    await ev(`document.querySelector('select[aria-label="Verification expiry unit"]').value; true`);
    await setVal('select[aria-label="Verification expiry unit"]', "Months"); await sleep(100);
    await setVal("#verificationExpiry", "6");
    await clickBtn("Save changes"); await sleep(800);
    const afterSave = await prisma.settings.findUnique({ where: { id: "singleton" } });
    check("Save changes persists the form via PUT", afterSave.maxAttempts === 5 && afterSave.sessionTimeoutMinutes === 60 && afterSave.verificationExpiryDays === 180 && (await mainText()).includes("Settings saved."), `maxAttempts ${afterSave.maxAttempts}, session ${afterSave.sessionTimeoutMinutes}, expiryDays ${afterSave.verificationExpiryDays}`);
    await go(APP + "/admin/settings");
    check("Saved values survive a reload (180 days shown as 6 Months)", (await val("#maxAttempts")) === "5" && (await val("#verificationExpiry")) === "6" && (await val('select[aria-label="Verification expiry unit"]')) === "Months");
    await setVal("#maxAttempts", "0"); await clickBtn("Save changes"); await sleep(300);
    check("Invalid input shows an error and doesn't save", (await mainText()).includes("Maximum attempts must be a whole number") && (await prisma.settings.findUnique({ where: { id: "singleton" } })).maxAttempts === 5);
    await clickBtn("Reset changes"); await sleep(200);

    // Danger zone: maintenance is scheduled (10 s to 12 h ahead), not switched on instantly
    const dbSet = () => prisma.settings.findUnique({ where: { id: "singleton" } });
    const dzText = () => ev(`[...document.querySelectorAll('main h3')].find(h=>h.textContent.includes('Danger zone')).parentElement.innerText`);
    const clickDz = (text) => ev(`(() => { const z=[...document.querySelectorAll('main h3')].find(h=>h.textContent.includes('Danger zone')).parentElement; const b=[...z.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}); if(!b) return false; b.click(); return true; })()`);
    const scheduleIn10s = async () => { await setVal("#maintenanceDelay", "10"); await setVal("#maintenanceDelayUnit", "seconds"); await ev(`document.querySelector('[data-testid=maintenance-schedule-form]').requestSubmit(); true`); await sleep(1000); };
    const z0 = await dzText();
    check("Danger zone offers scheduling maintenance (no instant switch); nothing on yet", (await ev(`!!document.querySelector('[data-testid=maintenance-schedule-form]')`)) && !/Disable platform/.test(z0) && !(await dbSet()).platformDisabled);
    await scheduleIn10s();
    const sch = await dbSet(); const [lcS] = await login("candidate@test.com");
    const cd = await ev(`document.querySelector('[data-testid=admin-maintenance-countdown]')?.textContent`);
    check("Scheduling shows a countdown and changes nothing yet (candidate can still sign in)", !!cd && !!sch.maintenanceScheduledAt && !sch.platformDisabled && lcS === 200, `countdown ${cd}, candidate login ${lcS}`);
    await clickDz("Cancel scheduled maintenance"); await sleep(800);
    const cs = await dbSet();
    check("Cancel scheduled maintenance: back to the schedule form, nothing scheduled or on", (await ev(`!!document.querySelector('[data-testid=maintenance-schedule-form]')`)) && !cs.maintenanceScheduledAt && !cs.platformDisabled);
    await scheduleIn10s();
    let on = false; for (let i = 0; i < 60 && !on; i++) { on = await ev(`!!document.querySelector('[data-testid=maintenance-on-banner]')`); if (!on) await sleep(500); }
    const dis = (await dbSet()).platformDisabled;
    const [lc] = await login("candidate@test.com");
    const t = await mainText();
    check("When the countdown runs out maintenance turns on: banner shown, candidate login blocked", on && dis && lc === 503 && t.includes("Maintenance mode is on.") && t.includes("Turn off maintenance mode"), `banner ${on}, db ${dis}, candidate login ${lc}`);
    await shot("settings-disabled.png");
    await clickDz("Turn off maintenance mode"); await sleep(200);
    check("Turning it off asks for confirmation first (still on)", (await dzText()).includes("Turn off maintenance mode?") && (await dbSet()).platformDisabled);
    await clickDz("Cancel"); await sleep(200);
    await clickDz("Turn off maintenance mode"); await sleep(200); await clickDz("Yes, turn off maintenance mode"); await sleep(800);
    const [lc2] = await login("candidate@test.com");
    check("Confirming turns it off; candidate login works", !(await dbSet()).platformDisabled && lc2 === 200 && !(await mainText()).includes("Maintenance mode is on."), `candidate login ${lc2}`);
    // The placeholder "Reset system data" button was replaced by a real "Clean up expired data"
    // (covered by its own suites; not clicked here, as it really deletes expired data).
    check("'Reset system data' is gone; Data cleanup offers 'Clean up expired data' instead", !(await mainText()).includes("Reset system data") && (await ev(`[...document.querySelectorAll('main button')].some(b=>b.textContent.trim()==='Clean up expired data')`)));
    console.log("    browser errors:", errs.length ? errs : "(none)");

    // Candidate-side UI: maintenance force-logout + recommendations off
    await go(APP + "/");
    await ev(`localStorage.setItem("credify_token", ${JSON.stringify(cand.token)}); localStorage.setItem("credify_user", ${JSON.stringify(JSON.stringify(cand.user))}); true`);
    await put({ platformDisabled: true });
    await go(APP + "/assessments"); await sleep(800);
    const loc = await ev("location.pathname + ' | ' + document.body.innerText.slice(0, 400).replace(/\\n+/g,' ')");
    check("Signed-in candidate is sent to the maintenance page", loc.startsWith("/maintenance") && /under maintenance/i.test(loc), loc.slice(0, 120));
    await put({ platformDisabled: false });
    ws.close();
  } catch (e) {
    console.error("TEST ERROR:", e.stack); results.push(false);
  } finally {
    if (chrome) chrome.kill();
    if (original) {
      const { id, updatedAt, ...rest } = original;
      await prisma.settings.update({ where: { id: "singleton" }, data: rest });
    }
    const aIds = created.assessments;
    await prisma.attemptAnswer.deleteMany({ where: { attempt: { assessmentId: { in: aIds } } } });
    await prisma.assessmentAttempt.deleteMany({ where: { assessmentId: { in: aIds } } });
    await prisma.assessmentQuestion.deleteMany({ where: { assessmentId: { in: aIds } } });
    await prisma.assessment.deleteMany({ where: { id: { in: aIds } } });
    await prisma.skillVerification.deleteMany({ where: { skillId: { in: created.skills } } });
    await prisma.skill.deleteMany({ where: { id: { in: created.skills } } });
    // Passing the "[reg]" assessment notifies the candidate that the skill was verified.
    await prisma.notification.deleteMany({ where: { title: { contains: TAG } } });
    await prisma.candidateProfile.deleteMany({ where: { userId: { in: created.users } } });
    await prisma.recruiterProfile.deleteMany({ where: { userId: { in: created.users } } });
    await prisma.user.deleteMany({ where: { id: { in: created.users } } });
    const fin = await prisma.settings.findUnique({ where: { id: "singleton" } });
    console.log(`\ncleanup -> users ${await prisma.user.count()}, skills ${await prisma.skill.count()}, assessments ${await prisma.assessment.count()}, attempts ${await prisma.assessmentAttempt.count()}, verifications ${await prisma.skillVerification.count()}`);
    console.log("final settings:", JSON.stringify({ allowRegistration: fin.allowRegistration, allowRecruiterRegistration: fin.allowRecruiterRegistration, platformDisabled: fin.platformDisabled, maxAttempts: fin.maxAttempts, randomizeQuestions: fin.randomizeQuestions, candidateMatching: fin.candidateMatching, skillRecommendations: fin.skillRecommendations, sessionTimeoutMinutes: fin.sessionTimeoutMinutes, defaultPassingScore: fin.defaultPassingScore, maxAssessmentDurationMinutes: fin.maxAssessmentDurationMinutes, verificationExpiryDays: fin.verificationExpiryDays, platformDescription: fin.platformDescription }));
    console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})().catch((e) => { console.error(e); process.exit(1); });
