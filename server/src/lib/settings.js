const prisma = require("./prisma");

// Platform settings live in a single row (id "singleton"). Many requests read
// them (auth, registration, attempts...), so the row is cached in memory and
// the cache is cleared whenever settings are saved. The short TTL covers edits
// made outside this process (e.g. directly in the database).
const SINGLETON_ID = "singleton";
const CACHE_MS = 5000;
let cached = null;
let cachedAt = 0;

// Returns the settings row, creating it with defaults the first time. If
// scheduled maintenance is due, it's started first, so everything that reads
// settings (sign-in, every signed-in request) sees maintenance mode on from the
// scheduled moment even if the timer in lib/maintenance.js was lost (restart).
async function getSettings() {
  if (!cached || Date.now() - cachedAt >= CACHE_MS) {
    cached = await prisma.settings.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID },
      update: {},
    });
    cachedAt = Date.now();
  }
  if (cached.maintenanceScheduledAt && cached.maintenanceScheduledAt.getTime() <= Date.now()) {
    await startDueMaintenance();
    return getSettings();
  }
  return cached;
}

// Turns maintenance mode on (the same flag an admin sets) and clears the schedule,
// if the scheduled time has passed. One conditional update, so a cancel arriving
// at the same moment either wins or finds maintenance already started.
async function startDueMaintenance() {
  const { count } = await prisma.settings.updateMany({
    where: { id: SINGLETON_ID, maintenanceScheduledAt: { lte: new Date() } },
    data: { platformDisabled: true, maintenanceScheduledAt: null },
  });
  forgetCachedSettings();
  if (count > 0) console.log("Scheduled maintenance started: maintenance mode is now on.");
  return count > 0;
}

// For changes made with a conditional updateMany: the next read goes to the database.
function forgetCachedSettings() {
  cached = null;
  cachedAt = 0;
}

async function updateSettings(data) {
  await getSettings(); // make sure the row exists
  cached = await prisma.settings.update({ where: { id: SINGLETON_ID }, data });
  cachedAt = Date.now();
  return cached;
}

module.exports = { getSettings, updateSettings, startDueMaintenance, forgetCachedSettings, SINGLETON_ID };
