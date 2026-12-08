// Shared setup for the end-to-end suites in this folder.
//
// These suites drive the real app in headless Chrome and change data directly in the
// database (settings, test-account preferences and passwords), restoring it afterwards.
// They refuse to run against anything but a local database.
const fs = require("fs");
const os = require("os");
const path = require("path");

const SERVER_DIR = path.join(__dirname, "..", "..");
require(path.join(SERVER_DIR, "node_modules/dotenv")).config({ path: path.join(SERVER_DIR, ".env"), quiet: true });

const dbHost = (() => {
  try { return new URL(process.env.DATABASE_URL).hostname; } catch { return ""; }
})();
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(dbHost)) {
  console.error(`Refusing to run: DATABASE_URL must point at a local database (host is "${dbHost || "not set"}").`);
  process.exit(1);
}

// The backend and frontend under test (defaults: `npm run dev` in server/ and client/).
const API = (process.env.E2E_API_URL || "http://localhost:5000").replace(/\/$/, "") + "/api";
const APP = (process.env.E2E_APP_URL || "http://localhost:5173").replace(/\/$/, "");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";

// Browser profiles and screenshots go to a temp folder, never into the repo.
const OUT = process.env.E2E_OUT_DIR || path.join(os.tmpdir(), "credify-e2e");
fs.mkdirSync(OUT, { recursive: true });

module.exports = { SERVER_DIR, API, APP, CHROME, OUT };
