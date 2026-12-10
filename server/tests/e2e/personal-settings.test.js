// Personal Settings page (/settings) + app-wide dark mode, for candidate, recruiter and admin:
// the settings API, name and notification preferences, password change confirmed by an
// emailed code, and Light / Dark / System themes across pages.
// Restores every account's name, preferences, theme and password afterwards.
// usage (backend + frontend running, local database): node tests/e2e/personal-settings.test.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const bcrypt = require(path.join(SERVER_DIR, "node_modules/bcrypt"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };
async function call(method, p, token, body) {
  const headers = { "Content-Type": "application/json" }; if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(API + p, { method, headers, body: body && JSON.stringify(body) }); const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return [r.status, d];
}
const login = async (e, pw = "test1234") => call("POST", "/auth/login", null, { email: e, password: pw });
const FLAGS = ["emailNotifications", "pushNotifications", "assessmentReminders", "marketingEmails"];
const LABELS = { emailNotifications: "Email notifications", pushNotifications: "Push notifications", assessmentReminders: "Assessment reminders", marketingEmails: "Marketing emails" };
const ROLES = [
  { email: "candidate@test.com", pages: ["/candidate/dashboard", "/candidate/jobs", "/candidate/profile"] },
  { email: "recruiter@test.com", pages: ["/recruiter/dashboard", "/recruiter/jobs", "/recruiter/find-candidates"] },
  { email: "admin@test.com", pages: ["/admin/dashboard", "/admin/users", "/admin/reports"] },
];
const DARK_CARD = "rgb(17, 24, 39)", WHITE = "rgb(255, 255, 255)";

(async () => {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok && (await fetch(APP)).ok) break; } catch {} await sleep(500); }
  const originals = {};
  for (const r of ROLES) originals[r.email] = await prisma.user.findUnique({ where: { email: r.email }, select: { id: true, name: true, theme: true, emailNotifications: true, pushNotifications: true, assessmentReminders: true, marketingEmails: true } });
  let chrome;
  try {
    console.log("=== API");
    const [ls, ld] = await login("candidate@test.com");
    const tok = ld.token;
    check("Login response now includes the theme", ls === 200 && ld.user.theme === originals["candidate@test.com"].theme);
    const [gs, gd] = await call("GET", "/users/me/settings", tok);
    check("GET returns name, email, the five preferences, the read-only 2FA status and the shared profile fields (nothing else)", gs === 200 && JSON.stringify(Object.keys(gd).sort()) === JSON.stringify(["assessmentReminders", "avatarUrl", "email", "emailNotifications", "githubUrl", "linkedinUrl", "marketingEmails", "name", "phone", "pushNotifications", "theme", "twoFactorEnabled"]), Object.keys(gd).sort().join(","));
    const bad = await Promise.all([{ theme: "purple" }, { emailNotifications: "yes" }, { name: "  " }, {}, { email: "x@y.com" }].map((b) => call("PUT", "/users/me/settings", tok, b)));
    check("Invalid updates -> 400 (bad theme, non-boolean flag, blank name, nothing to update, email only)", bad.every(([s]) => s === 400), bad.map(([, d]) => d.error).join(" | "));
    check("Logged out -> 401", (await call("GET", "/users/me/settings"))[0] === 401);

    chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9376", `--user-data-dir=${path.join(OUT, "chrome-profile-theme")}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" });
    let target; for (let i = 0; i < 40 && !target; i++) { try { target = (await (await fetch("http://127.0.0.1:9376/json/list")).json()).find((x) => x.type === "page"); } catch {} if (!target) await sleep(250); }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
    let id = 0; const pend = new Map(); let errs = []; let reqs = [];
    const send = (m, p = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
    ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
      if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/") && m.params.request.method !== "OPTIONS") reqs.push(m.params.request.method + " " + new URL(m.params.request.url).pathname);
      if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errs.push(m.params.args.map((x) => x.value ?? x.description).join(" ").split("\n")[0]); });
    const ev = async (x) => (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
    const go = async (u) => { await send("Page.navigate", { url: u }); await sleep(1900); };
    const setInput = (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    const save = async () => { await ev(`document.querySelector('main form').requestSubmit(); true`); await sleep(1500); return ev(`({ ok: document.querySelector('main [role=status]')?.textContent || '', err: document.querySelector('main [role=alert]')?.textContent || '' })`); };
    const themeBtn = async (t) => { await ev(`[...document.querySelectorAll('main button[aria-pressed]')].find(b=>b.textContent.toLowerCase().startsWith(${JSON.stringify(t)})).click(); true`); await sleep(150); };
    const look = () => ev(`(() => { const card=document.querySelector('main .bg-white, aside.bg-white, header.bg-white, .bg-white'); return { dark: document.documentElement.classList.contains('dark'), card: card ? getComputedStyle(card).backgroundColor : null, html: getComputedStyle(document.documentElement).backgroundColor }; })()`);
    const headerName = () => ev(`(() => { const av=[...document.querySelectorAll('header div.rounded-full')].find(d=>d.className.includes('h-8')); return av ? [...av.closest('button').querySelectorAll('span')].map(s=>s.textContent.trim()).find(Boolean) : null; })()`);
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");

    for (const role of ROLES) {
      const orig = originals[role.email];
      const [, acct] = await login(role.email);
      console.log(`\n=== ${acct.user.role} (${orig.name})`);
      errs = [];
      await go(APP + "/");
      await ev(`localStorage.clear(); localStorage.setItem("credify_token", ${JSON.stringify(acct.token)}); localStorage.setItem("credify_user", ${JSON.stringify(JSON.stringify(acct.user))}); true`);
      await go(APP + "/settings");
      const loaded = await ev(`({ name: document.querySelector('#settings-name')?.value, email: document.querySelector('[data-testid=settings-email]')?.textContent, emailInput: !!document.querySelector('main input[type=email]'), flags: Object.fromEntries([...document.querySelectorAll('main [role=switch]')].map(b=>[b.getAttribute('aria-label'), b.getAttribute('aria-checked')==='true'])), theme: [...document.querySelectorAll('main button[aria-pressed=true]')].map(b=>b.textContent)[0] })`);
      check("Real name and email load; email is read-only; toggles match the database", loaded.name === orig.name && loaded.email === role.email && !loaded.emailInput && FLAGS.every((f) => loaded.flags[LABELS[f]] === orig[f]) && loaded.theme.toLowerCase().startsWith(orig.theme), JSON.stringify(loaded));

      // name + all four toggles flipped, password left blank
      reqs = [];
      await setInput("#settings-name", `${orig.name} Edited`);
      for (const f of FLAGS) await ev(`document.querySelector('main [role=switch][aria-label="${LABELS[f]}"]').click(); true`);
      const r1 = await save();
      check("Save with blank password fields -> 'Settings saved.'; no change-password request sent", r1.ok === "Settings saved." && !r1.err && reqs.includes("PUT /api/users/me/settings") && !reqs.some((r) => r.includes("change-password")), JSON.stringify(reqs));
      const db1 = await prisma.user.findUnique({ where: { id: orig.id } });
      check("Name and every toggle stored", db1.name === `${orig.name} Edited` && FLAGS.every((f) => db1[f] === !orig[f]));
      await go(APP + "/settings");
      const re = await ev(`({ name: document.querySelector('#settings-name').value, flags: Object.fromEntries([...document.querySelectorAll('main [role=switch]')].map(b=>[b.getAttribute('aria-label'), b.getAttribute('aria-checked')==='true'])) })`);
      check("After a reload the new name and all four toggle states are still there", re.name === `${orig.name} Edited` && FLAGS.every((f) => re.flags[LABELS[f]] === !orig[f]));
      await go(APP + role.pages[0]);
      check("Header on another page shows the new name (no sign-in again)", (await headerName()) === `${orig.name} Edited`, await headerName());

      // password change through this page: its own form (separate from Save changes),
      // confirmed by a 6-digit code emailed to the user
      await go(APP + "/settings");
      const PW = "[data-testid=settings-password]";
      const pwState = () => ev(`({ step: document.querySelector('${PW} [data-testid=pw-code-step]') ? 'code' : document.querySelector('${PW} [data-testid=pw-form-step]') ? 'form' : 'none', error: document.querySelector('${PW} [data-testid=pw-error]')?.textContent || '' })`);
      const submitPw = async () => { await ev(`document.querySelector('${PW} form').requestSubmit(); true`); await sleep(1500); return pwState(); };
      const codesBefore = await prisma.passwordChangeCode.count({ where: { userId: orig.id } });
      await setInput("#settings-pw-currentPassword", "wrong-pass-1"); await setInput("#settings-pw-newPassword", "settingsNew99"); await setInput("#settings-pw-confirmPassword", "settingsNew99");
      const rw = await submitPw();
      check("Wrong current password -> 'Current password is incorrect.', still on step 1, no code issued", rw.step === "form" && rw.error === "Current password is incorrect." && (await prisma.passwordChangeCode.count({ where: { userId: orig.id } })) === codesBefore, rw.error);
      await setInput("#settings-pw-currentPassword", "test1234"); await setInput("#settings-pw-confirmPassword", "settingsNew9X");
      reqs = [];
      const rm = await submitPw();
      check("Mismatched new passwords caught before sending", rm.step === "form" && rm.error === "The new passwords don't match." && !reqs.some((r) => r.includes("change-password")), rm.error);
      await setInput("#settings-pw-confirmPassword", "settingsNew99");
      reqs = [];
      const rc = await submitPw();
      const midL = (await login(role.email))[0];
      // Email is off in tests: give the issued code a known value, as if read from the email.
      const issued = await prisma.passwordChangeCode.findFirst({ where: { userId: orig.id, used: false }, orderBy: { createdAt: "desc" } });
      if (issued) await prisma.passwordChangeCode.update({ where: { id: issued.id }, data: { codeHash: await bcrypt.hash("246810", 10) } });
      await ev(`(() => { const ins=[...document.querySelectorAll('${PW} [data-testid=pw-code-step] input')]; "246810".split('').forEach((d,i)=>{ Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(ins[i], d); ins[i].dispatchEvent(new Event('input',{bubbles:true})); }); return true; })()`);
      const rv = await submitPw();
      const banner = await ev(`document.querySelector('main [role=status]')?.textContent || ''`);
      const oldL = (await login(role.email))[0], newL = (await login(role.email, "settingsNew99"))[0];
      check("Password change works: code step, password unchanged until the code; then 'Your password has been changed.'; old password 401, new one 200; form reset", rc.step === "code" && !!issued && reqs.includes("POST /api/auth/change-password") && midL === 200 && rv.step === "form" && banner === "Your password has been changed." && oldL === 401 && newL === 200 && (await ev(`document.querySelector('#settings-pw-currentPassword').value`)) === "", `${rc.step} -> ${rv.step} ${rv.error} | "${banner}" | mid ${midL} old ${oldL} new ${newL}`);

      // dark mode across pages
      await themeBtn("dark"); await save();
      const onSettings = await look();
      const darkPages = [];
      for (const pg of role.pages.slice(0, 2)) { await go(APP + pg); darkPages.push({ pg, ...(await look()) }); }
      check("Dark: saved, then Settings and two other pages are dark (html.dark, dark card/page backgrounds)", (await prisma.user.findUnique({ where: { id: orig.id } })).theme === "dark" && onSettings.dark && [onSettings, ...darkPages].every((x) => x.dark && x.card === DARK_CARD && x.html !== WHITE), JSON.stringify(darkPages.map((d) => `${d.pg}: ${d.card}`)));
      if (role.email === "recruiter@test.com") await send("Page.captureScreenshot", { format: "png" }).then((r) => fs.writeFileSync(path.join(OUT, "dark-recruiter.png"), Buffer.from(r.result.data, "base64")));
      await send("Page.reload"); await sleep(1900);
      check("Still dark after a full page reload (applied before the app loads)", (await look()).dark);

      // system follows the OS, live
      await go(APP + "/settings"); await themeBtn("system"); await save();
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await sleep(300);
      await go(APP + role.pages[1]);
      const sysDark = await look();
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] }); await sleep(400);
      const sysLight = await look(); // same page, no reload
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] }); await sleep(400);
      const sysDarkAgain = await look();
      check("System: dark when the OS is dark, switches to light and back live without a reload", sysDark.dark && !sysLight.dark && sysLight.card === WHITE && sysDarkAgain.dark, `${sysDark.dark} -> ${sysLight.dark} -> ${sysDarkAgain.dark}`);
      await send("Emulation.setEmulatedMedia", { features: [] });

      // back to light
      await go(APP + "/settings"); await themeBtn("light"); await save();
      await go(APP + role.pages[2]);
      const lightAgain = await look();
      check("Light: restores the normal white app", !lightAgain.dark && lightAgain.card === WHITE, lightAgain.card);
      console.log("    browser errors:", errs.length ? errs : "(none)");
    }

    console.log("\n=== Signed out");
    await go(APP + "/"); await ev("localStorage.clear(); true"); await go(APP + "/login");
    check("Signed-out pages are light", !(await look()).dark);
    ws.close();
  } catch (e) { console.error("TEST ERROR:", e.stack); results.push(false); }
  finally {
    if (chrome) chrome.kill();
    const hash = await bcrypt.hash("test1234", 10);
    for (const r of ROLES) {
      const { id, ...orig } = originals[r.email];
      await prisma.user.update({ where: { id }, data: { ...orig, passwordHash: hash } });
      await prisma.passwordChangeCode.deleteMany({ where: { userId: id } });
    }
    const after = await Promise.all(ROLES.map(async (r) => { const u = await prisma.user.findUnique({ where: { email: r.email } }); return `${u.name}/${u.theme}/${FLAGS.map((f) => (u[f] ? 1 : 0)).join("")}/login ${(await login(r.email))[0]}`; }));
    console.log(`\ncleanup -> ${after.join(" | ")}`);
    console.log(`${results.filter(Boolean).length}/${results.length} checks passed`); process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
