// Runs every end-to-end suite in this folder, one after another (each one runs even if an
// earlier one failed), then prints a summary. Exits with 1 if any suite failed.
// usage (from server/): npm run test:e2e
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const suites = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js")).sort();
const summary = [];
for (const suite of suites) {
  console.log(`\n##### ${suite}\n`);
  const { status } = spawnSync(process.execPath, [path.join(__dirname, suite)], { stdio: "inherit" });
  summary.push([suite, status === 0]);
}

console.log("\n##### Summary");
for (const [suite, ok] of summary) console.log(`${ok ? "PASS" : "FAIL"} ${suite}`);
process.exit(summary.every(([, ok]) => ok) ? 0 : 1);
