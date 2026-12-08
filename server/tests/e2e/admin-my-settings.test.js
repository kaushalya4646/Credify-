// Admin "My Settings" (/admin/my-settings): reachable from every admin page (sidebar and
// profile menu), Light / Dark / System apply and persist (reload, sign out and in, first
// paint), the setting is per admin account (checked with a temporary second admin), the
// notification switches save, System Settings is untouched, and the page reads well in
// dark mode. Restores admin@test.com's preferences and the candidate's theme, and deletes
// the temporary admin, afterwards.
// usage (backend + frontend running, local database): node tests/e2e/admin-my-settings.test.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const bcrypt = require(path.join(SERVER_DIR, "node_modules/bcrypt"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SCAN = `(${darkScan})()`;
const results = [];
const check = (n, ok, d = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d !== "" ? " — " + d : ""}`); };
const PREFS = { theme: true, emailNotifications: true, pushNotifications: true, assessmentReminders: true, marketingEmails: true, name: true };
const ADMIN2 = "reg-admin2@test.local";
const ADMIN_PAGES = ["/admin/dashboard", "/admin/users", "/admin/career-roles", "/admin/skills", "/admin/assessments", "/admin/reports", "/admin/settings", "/admin/profile", "/admin/feedback", "/admin/help-center", "/admin/privacy-policy", "/admin/terms-of-service", "/admin/about-us", "/admin/marketing-submissions", "/admin/my-settings"];

// Runs in the page: counts light patches and low-contrast text (WCAG ratio < 3 unreadable,
// < 4.5 weak) on whatever is visible.
function darkScan() {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  // modern Chrome may report oklch(); convert via a canvas
  const cv = document.createElement("canvas").getContext("2d");
  const rgb = (c) => { if (!c || c === "transparent") return null; if (!/^rgb/.test(c)) { cv.fillStyle = "#000"; cv.fillStyle = c; const f = cv.fillStyle; if (f[0] === "#") { const n = parseInt(f.slice(1), 16); return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 }; } return parse(f); } return parse(c); };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 11, g: 18, b: 32, a: 1 }; };
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.1; };
  const desc = (e) => { const cls = (e.getAttribute("class") || "").split(/\s+/).filter((c) => /(bg|text|border)-/.test(c)).slice(0, 4).join(" "); return (e.tagName.toLowerCase() + (cls ? "." + cls : "")).slice(0, 90); };
  const bright = [], low = [], lowAA = [];
  for (const e of document.body.querySelectorAll("*")) {
    if (!vis(e) || e.closest("svg") || /^(IMG|SVG|CANVAS|VIDEO|IFRAME)$/.test(e.tagName)) continue;
    const s = getComputedStyle(e);
    const bg = rgb(s.backgroundColor);
    if (bg && bg.a > 0.5 && lum(bg) > 0.55) { const r = e.getBoundingClientRect(); if (r.width * r.height > 600) bright.push(desc(e)); }
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (own) { const fg = rgb(s.color); if (fg) { const cr = ratio(fg, bgOf(e)); const k = desc(e) + ' "' + e.textContent.trim().slice(0, 30) + '"'; if (cr < 3) low.push(k); else if (cr < 4.5) lowAA.push(k + " " + cr.toFixed(1)); } }
  }
  const dark = document.documentElement.classList.contains("dark");
  return { dark, path: location.pathname, bright: bright.length, low: low.length, lowAA: lowAA.length, brightEx: [...new Set(bright)].slice(0, 5), lowEx: [...new Set(low)].slice(0, 5), weakEx: [...new Set(lowAA)].slice(0, 4) };
}

const chromes = [];
async function browser(port, profile) {
  chromes.push(spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(OUT, profile)}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" }));
  let t; for (let i = 0; i < 40 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} if (!t) await sleep(250); }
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
    reload: async () => { await send("Page.reload"); await sleep(1800); },
    waitFor: async (expr, ms = 8000) => { for (let i = 0; i < ms / 200; i++) { const v = await ev(expr); if (v) return v; await sleep(200); } return null; },
    setVal: (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`),
    clickText: (txt, scope = "document") => ev(`(() => { const b=[...${scope}.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true; })()`),
    isDark: () => ev(`document.documentElement.classList.contains('dark')`),
    path: () => ev(`location.pathname`),
    pick: (t) => ev(`(() => { const b=[...document.querySelectorAll('[aria-pressed]')].find(x=>x.textContent.trim().toLowerCase().startsWith(${JSON.stringify(t)})); if(!b) return false; b.click(); return true; })()`),
    save: async () => { await ev(`document.querySelector('[data-testid=admin-my-settings] form button[type=submit]').click(); true`); return b.waitFor(`document.body.innerText.includes('Settings saved.')`, 6000); },
  };
  b.login = async (email) => {
    // Clear on the app's own origin (the profile persists between runs: a token for a
    // since-deleted account would sign the page out again mid-login), then load fresh.
    await b.go("/login");
    await b.ev(`localStorage.clear(); sessionStorage.clear(); true`);
    await b.go("/login"); await b.waitFor(`!!document.getElementById('email')`);
    await b.setVal("#email", email); await b.setVal("#password", "test1234"); await b.clickText("Log in");
    const ok = await b.waitFor(`location.pathname === '/admin/dashboard'`, 10000);
    if (!ok) console.log(`  [login ${email} stuck on ${await b.ev("location.pathname")}: ${JSON.stringify(await b.ev(`({ alert: [...document.querySelectorAll('[role=alert],.text-red-600,.text-red-700')].map(e => e.textContent.trim()).join(' | '), email: document.getElementById('email')?.value, pwLen: document.getElementById('password')?.value.length, button: [...document.querySelectorAll('button')].map(x => x.textContent.trim() + (x.disabled ? '(disabled)' : '')).join(', ') })`))}]`);
    return ok;
  };
  b.logout = async () => {
    await b.ev(`(() => { const btn=[...document.querySelectorAll('header button')].find(x => x.querySelector('.rounded-full')); btn.click(); return true; })()`);
    await sleep(300);
    await b.ev(`(() => { const x=[...document.querySelectorAll('button,a')].find(y=>/^log ?out$/i.test(y.textContent.trim())); x.click(); return true; })()`);
    return b.waitFor(`location.pathname === '/login'`, 8000);
  };
  return b;
}
const userPrefs = (email) => prisma.user.findUnique({ where: { email }, select: PREFS });

(async () => {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok && (await fetch(APP)).ok) break; } catch {} await sleep(500); }
  const adminBefore = await userPrefs("admin@test.com");
  const candBefore = await userPrefs("candidate@test.com");
  const settingsBefore = await prisma.settings.findUnique({ where: { id: "singleton" } });
  let admin2Id = null;
  try {
    await prisma.user.update({ where: { email: "admin@test.com" }, data: { theme: "light", pushNotifications: true, emailNotifications: true, marketingEmails: false } });
    await prisma.user.deleteMany({ where: { email: ADMIN2 } });
    admin2Id = (await prisma.user.create({ data: { email: ADMIN2, name: "Second Admin", role: "ADMIN", passwordHash: await bcrypt.hash("test1234", 10), emailVerified: true, emailVerifiedAt: new Date(), theme: "light" } })).id;

    const A = await browser(9531, "chrome-myset-a"), B = await browser(9532, "chrome-myset-b");
    check("admin and second admin signed in", (await A.login("admin@test.com")) && (await B.login(ADMIN2)));

    console.log("\n=== Reaching it");
    const sidebar = await A.ev(`(() => { const a=document.querySelector('aside'); const links=[...a.querySelectorAll('a')].map(x=>x.textContent.trim()); const my=a.querySelector('[data-testid=admin-my-settings-link]'); const group=my.parentElement; return { links, group: group.innerText.replace(/\\s+/g,' ').trim(), sysInPlatformNav: !!a.querySelector('nav a[href="/admin/settings"]'), myInPlatformNav: !!a.querySelector('nav a[href="/admin/my-settings"]') }; })()`);
    check("sidebar: System Settings in the platform list, My Settings in a separate 'Your account' group", sidebar.sysInPlatformNav && !sidebar.myInPlatformNav && /^your account my settings$/i.test(sidebar.group), JSON.stringify(sidebar.group));
    let everywhere = [];
    for (const p of ADMIN_PAGES) {
      await A.go(p); await A.waitFor(`!!document.querySelector('aside [data-testid=admin-my-settings-link]')`, 5000);
      const r = await A.ev(`({ my: document.querySelectorAll('aside [data-testid=admin-my-settings-link]').length, sys: document.querySelectorAll('aside a[href="/admin/settings"]').length })`);
      if (r.my !== 1 || r.sys !== 1) everywhere.push(`${p}: my=${r.my} sys=${r.sys}`);
    }
    check(`all ${ADMIN_PAGES.length} admin pages have one My Settings and one System Settings entry`, everywhere.length === 0, everywhere.join("; "));
    await A.go("/admin/dashboard");
    await A.ev(`document.querySelector('aside [data-testid=admin-my-settings-link]').click(); true`);
    check("clicking it opens /admin/my-settings", await A.waitFor(`location.pathname === '/admin/my-settings' && !!document.querySelector('[data-testid=admin-my-settings] form')`));
    const hl = await A.ev(`({ my: document.querySelector('aside [data-testid=admin-my-settings-link]').className.includes('text-primary'), sys: document.querySelector('aside a[href="/admin/settings"]').className.includes('text-primary') })`);
    check("My Settings is highlighted, System Settings isn't", hl.my && !hl.sys);
    const content = await A.ev(`(() => { const r=document.querySelector('[data-testid=admin-my-settings]'); return { text: r.innerText, themes: [...r.querySelectorAll('[aria-pressed]')].map(b=>b.querySelector('span').textContent.trim().toLowerCase()), switches: [...r.querySelectorAll('[role=switch]')].map(s=>s.getAttribute('aria-label')) }; })()`);
    check("page: Appearance (light/dark/system), the light one chosen", content.themes.join() === "light,dark,system" && (await A.ev(`document.querySelector('[aria-pressed=true]').textContent.trim().toLowerCase().startsWith('light')`)));
    check("page: email, push and marketing notifications (no assessment reminders)", content.switches.join() === "Email notifications,Push notifications,Marketing emails", content.switches.join(", "));
    check("page: says it's personal and points to My Profile and System Settings", /only change Credify for your account/.test(await A.ev(`document.querySelector('header').innerText`)) && /My Profile/.test(content.text) && /System Settings/.test(content.text));
    await A.ev(`(() => { const btn=[...document.querySelectorAll('header button')].find(x => x.querySelector('.rounded-full')); btn.click(); return true; })()`); await sleep(300);
    const menu = await A.ev(`[...document.querySelectorAll('header a')].map(a => a.textContent.trim() + '->' + a.getAttribute('href')).join(', ')`);
    check("profile menu: My Settings -> /admin/my-settings (no longer System Settings)", menu.includes("My Settings->/admin/my-settings") && !menu.includes("->/admin/settings"), menu);
    await A.ev(`document.body.click(); true`);

    console.log("\n=== Dark: applies and persists");
    await A.go("/admin/my-settings"); await A.waitFor(`!!document.querySelector('[data-testid=admin-my-settings] form')`);
    await A.pick("dark");
    check("choosing doesn't apply until saved", !(await A.isDark()));
    check("save -> 'Settings saved.'", await A.save());
    check("applies at once (no reload)", await A.isDark());
    check("stored for admin@test.com: dark", (await userPrefs("admin@test.com")).theme === "dark");
    let pagesDark = [];
    for (const p of ["/admin/dashboard", "/admin/users", "/admin/settings", "/admin/profile", "/admin/feedback"]) { await A.go(p); if (!(await A.isDark())) pagesDark.push(p); }
    check("across the admin workspace (dashboard, users, system settings, profile, feedback)", pagesDark.length === 0, pagesDark.join(", "));
    await A.reload();
    check("after a reload", await A.isDark());
    check("after signing out and in again", (await A.logout()) && (await A.login("admin@test.com")) && (await A.isDark()));
    check("dark from the first paint (index.html script, before React)", await A.ev(`new Promise(r => { const f = document.createElement('iframe'); f.src = '/admin/dashboard'; f.style.cssText='position:fixed;width:10px;height:10px;left:-50px'; f.onload = () => r(f.contentDocument.documentElement.classList.contains('dark')); document.body.appendChild(f); })`));

    console.log("\n=== Per admin account");
    await B.go("/admin/dashboard");
    check("second admin still light", !(await B.isDark()));
    check("second admin's stored theme: light", (await userPrefs(ADMIN2)).theme === "light");
    await B.go("/admin/my-settings"); await B.waitFor(`!!document.querySelector('[data-testid=admin-my-settings] form')`);
    check("second admin's page shows Light chosen (their own)", await B.ev(`document.querySelector('[aria-pressed=true]').textContent.trim().toLowerCase().startsWith('light')`));
    await B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await B.pick("system");
    check("second admin saves System", await B.save());
    check("System + device dark -> dark", await B.isDark());
    await B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] }); await sleep(400);
    check("System follows the device live: device light -> light", !(await B.isDark()));
    await B.reload();
    check("System persists after a reload", !(await B.isDark()) && (await userPrefs(ADMIN2)).theme === "system");
    await A.reload();
    check("admin@test.com unaffected: still dark", (await A.isDark()) && (await userPrefs("admin@test.com")).theme === "dark");
    check("candidate's theme unaffected", (await userPrefs("candidate@test.com")).theme === candBefore.theme);

    console.log("\n=== Light, and a notification switch");
    await A.go("/admin/my-settings"); await A.waitFor(`!!document.querySelector('[data-testid=admin-my-settings] form')`);
    await A.pick("light");
    await A.ev(`document.querySelector('[role=switch][aria-label="Push notifications"]').click(); true`);
    check("admin saves Light + push off", await A.save());
    check("light at once", !(await A.isDark()));
    const aNow = await userPrefs("admin@test.com"), bNow = await userPrefs(ADMIN2);
    check("stored: light, push off (admin@test.com only)", aNow.theme === "light" && aNow.pushNotifications === false && bNow.pushNotifications === true);
    check("name and assessment reminders not touched by this page", aNow.name === adminBefore.name && aNow.assessmentReminders === adminBefore.assessmentReminders);
    await A.reload(); await A.waitFor(`!!document.querySelector('[data-testid=admin-my-settings] form')`);
    check("after reload: light, and the push switch shows off", !(await A.isDark()) && (await A.ev(`document.querySelector('[role=switch][aria-label="Push notifications"]').getAttribute('aria-checked')`)) === "false");

    console.log("\n=== System Settings untouched");
    const settingsAfter = await prisma.settings.findUnique({ where: { id: "singleton" } });
    const changed = Object.keys(settingsBefore).filter((k) => JSON.stringify(settingsBefore[k]) !== JSON.stringify(settingsAfter[k]));
    check("platform settings row unchanged by all of the above", changed.length === 0, changed.join(", "));
    await A.go("/admin/settings"); await A.waitFor(`/General settings/.test(document.body.innerText)`);
    const sys = await A.ev(`(() => { const m=document.querySelector('main') || document.body; return { text: m.innerText, themeButtons: m.querySelectorAll('[aria-pressed]').length }; })()`);
    check("System Settings: no Appearance / theme choice", sys.themeButtons === 0 && !/Appearance/.test(sys.text));
    check("System Settings: still its platform sections", ["General settings", "User management", "Assessment settings", "Verification settings", "Privacy & security", "Danger zone"].every((s) => sys.text.includes(s)));

    console.log("\n=== The new page in dark mode");
    await A.go("/admin/my-settings"); await A.waitFor(`!!document.querySelector('[data-testid=admin-my-settings] form')`);
    await A.pick("dark"); await A.save();
    await A.ev(`document.documentElement.classList.add('dark'); true`); await sleep(400);
    const s = await A.ev(SCAN);
    fs.writeFileSync(path.join(OUT, "admin-my-settings-dark.jpg"), Buffer.from((await A.send("Page.captureScreenshot", { format: "jpeg", quality: 75 })).result.data, "base64"));
    check("dark: no bright patches, no unreadable or weak text (with the saved message showing)", s.dark && s.path === "/admin/my-settings" && s.bright === 0 && s.low === 0 && s.lowAA === 0, `bright=${s.bright} unreadable=${s.low} weak=${s.lowAA} ${[...s.brightEx, ...s.lowEx, ...(s.weakEx || [])].join(" | ")}`);
    await A.pick("light"); await A.save(); await sleep(300);
    fs.writeFileSync(path.join(OUT, "admin-my-settings-light.jpg"), Buffer.from((await A.send("Page.captureScreenshot", { format: "jpeg", quality: 75 })).result.data, "base64"));
    const errs = [...A.errs, ...B.errs];
    check("no uncaught page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { check("script error", false, e.stack); }
  finally {
    await prisma.user.update({ where: { email: "admin@test.com" }, data: { theme: adminBefore.theme, emailNotifications: adminBefore.emailNotifications, pushNotifications: adminBefore.pushNotifications, assessmentReminders: adminBefore.assessmentReminders, marketingEmails: adminBefore.marketingEmails } });
    await prisma.user.update({ where: { email: "candidate@test.com" }, data: { theme: candBefore.theme } });
    if (admin2Id) { await prisma.notification.deleteMany({ where: { userId: admin2Id } }); await prisma.twoFactorCode.deleteMany({ where: { userId: admin2Id } }); await prisma.user.delete({ where: { id: admin2Id } }); }
    console.log(`\nrestored admin@test.com (theme ${adminBefore.theme}) and the candidate's theme; temporary admin deleted: ${!(await prisma.user.findUnique({ where: { email: ADMIN2 } }))}`);
    chromes.forEach((c) => c.kill());
    await prisma.$disconnect();
    console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
