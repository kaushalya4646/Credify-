// Scheduled maintenance across backend restarts (like pm2 restart), API only. Starts its own
// backend on a separate port (E2E_RESTART_PORT, default 5057) so it can stop and start it:
//  - restarted mid-countdown: the new process picks up the stored start time and turns
//    maintenance on at that time by itself, with no requests made;
//  - down when the time passes: maintenance doesn't start while it's down, and starts
//    straight away when the server comes back.
// It shares the local database with any other backend you have running. That other backend
// only starts a due schedule when it receives a request, so keep its browser tabs closed while
// this runs (npm run test:e2e opens none at this point).
// Takes about 1 minute. Maintenance is always left off, with nothing scheduled.
// usage (local database): node tests/e2e/maintenance-restart.test.js
const { spawn } = require("child_process");
const path = require("path");
const { SERVER_DIR } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const PORT = process.env.E2E_RESTART_PORT || "5057";
const API = `http://localhost:${PORT}/api`;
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

// ---- backend process we control ----
let server = null;
const serverLog = [];
async function startServer() {
  server = spawn(process.execPath, ["src/server.js"], { cwd: SERVER_DIR, env: { ...process.env, PORT, EMAIL_DISABLED: "true" }, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", (d) => serverLog.push(String(d).trim()));
  server.stderr.on("data", (d) => serverLog.push("ERR " + String(d).trim()));
  for (let i = 0; i < 60; i++) { try { if ((await fetch(API + "/health")).ok) return; } catch {} await sleep(250); }
  throw new Error("server didn't start");
}
async function stopServer() {
  if (!server) return;
  const p = server; server = null;
  await new Promise((r) => { p.once("exit", r); p.kill(); });
}

(async () => {
  try {
    await startServer();
    await resetMaintenance();
    const login = async (e) => (await call("POST", "/auth/login", { email: e, password: "test1234" }))[1].token;
    let admin = await login("admin@test.com");
    let cand = await login("candidate@test.com");
    const near = (d, seconds) => d && Math.abs(new Date(d).getTime() - Date.now() - seconds * 1000) < 3000;

    console.log("\n=== 4. Restart mid-countdown (like pm2 restart)");
    await call("POST", "/admin/maintenance/schedule", { amount: 20, unit: "seconds" }, admin);
    const t0 = Date.now();
    await sleep(3000); await stopServer();
    check("server stopped 3s into a 20s countdown; still scheduled", !!(await row()).maintenanceScheduledAt);
    await sleep(3000); await startServer();
    let resumed = false; for (let i = 0; i < 20 && !resumed; i++) { resumed = serverLog.some((l) => /Scheduled maintenance starts at/.test(l)); if (!resumed) await sleep(100); }
    check("restarted: it picked up the stored time", resumed, serverLog.filter((l) => /maintenance/i.test(l)).join(" | "));
    // No requests at all until checking the DB: only the re-armed timer can turn it on.
    await sleep(Math.max(0, t0 + 19000 - Date.now()));
    check("1s before the time: not on yet", (await row()).platformDisabled === false);
    await sleep(Math.max(0, t0 + 21500 - Date.now()));
    const r4 = await row();
    check("1.5s after the time: on, with no requests made (re-armed timer)", r4.platformDisabled === true && r4.maintenanceScheduledAt === null);
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin);

    console.log("\n=== 5. Server down when the time passes");
    await call("POST", "/admin/maintenance/schedule", { amount: 10, unit: "seconds" }, admin);
    await stopServer();
    await sleep(12000);
    const r5a = await row();
    check("while down past the time: still just scheduled", r5a.platformDisabled === false && !!r5a.maintenanceScheduledAt);
    await startServer();
    await sleep(1000);
    const r5 = await row();
    check("on startup: maintenance turned on straight away", r5.platformDisabled === true && r5.maintenanceScheduledAt === null);
    await call("PUT", "/admin/settings", { platformDisabled: false }, admin);

  } catch (e) { check("script error", false, e.stack); }
  finally {
    if (!server) await startServer().catch(() => {});
    await resetMaintenance();
    console.log("\nmaintenance restored: off, nothing scheduled, no estimate");
    const errLines = serverLog.filter((l) => l.startsWith("ERR") && !/injected env/.test(l)); // dotenv's banner goes to stderr
    console.log("server errors logged:", errLines.length ? errLines.join("\n") : "none");
    await stopServer();
    // Another backend on this database may have cached "on" in the last 5 seconds.
    await sleep(6000);
    await prisma.$disconnect();
    console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
