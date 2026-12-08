const prisma = require("../lib/prisma");
const { getSettings, forgetCachedSettings, SINGLETON_ID } = require("../lib/settings");
const { parseDelay, parseEstimate, armMaintenanceTimer, clearMaintenanceTimer } = require("../lib/maintenance");

// GET /api/maintenance-status — for the countdown on signed-in pages and the
// public /maintenance page (no sign-in needed).
// { active, scheduled, scheduledAt, estimatedEndAt, serverTime }. serverTime lets
// the browser count down correctly even if its clock is off.
async function getMaintenanceStatus(req, res) {
  try {
    const s = await getSettings();
    res.set("Cache-Control", "no-store");
    res.json({
      active: s.platformDisabled,
      scheduled: !!s.maintenanceScheduledAt,
      scheduledAt: s.maintenanceScheduledAt,
      estimatedEndAt: s.maintenanceEstimatedEndAt,
      serverTime: new Date(),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load the maintenance status." });
  }
}

// POST /api/admin/maintenance/schedule { amount, unit: "seconds" | "minutes" | "hours" }
// Starts maintenance mode after the delay (10 seconds to 12 hours). Until then
// everyone can keep working; candidates and recruiters see a countdown.
async function scheduleMaintenance(req, res) {
  try {
    const { seconds, error } = parseDelay(req.body);
    if (error) return res.status(400).json({ error });

    const at = new Date(Date.now() + seconds * 1000);
    await getSettings(); // make sure the row exists
    // Only from "off": not while maintenance is on or already scheduled.
    const { count } = await prisma.settings.updateMany({
      where: { id: SINGLETON_ID, platformDisabled: false, maintenanceScheduledAt: null },
      data: { maintenanceScheduledAt: at },
    });
    forgetCachedSettings();
    if (count === 0) {
      const s = await getSettings();
      return res.status(409).json({
        error: s.platformDisabled
          ? "Maintenance mode is already on."
          : "Maintenance is already scheduled. Cancel it first to choose a different time.",
      });
    }
    armMaintenanceTimer(at);
    res.json(await getSettings());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not schedule maintenance." });
  }
}

// DELETE /api/admin/maintenance/schedule — cancels a countdown before it ends.
// Maintenance mode is never turned on. (Once it's on, it's turned off as before:
// PUT /api/admin/settings { platformDisabled: false }.)
async function cancelScheduledMaintenance(req, res) {
  try {
    await getSettings(); // starts it first if it's already due
    const { count } = await prisma.settings.updateMany({
      where: { id: SINGLETON_ID, platformDisabled: false, maintenanceScheduledAt: { not: null } },
      data: { maintenanceScheduledAt: null, maintenanceEstimatedEndAt: null },
    });
    forgetCachedSettings();
    if (count === 0) {
      const s = await getSettings();
      return res.status(409).json({
        error: s.platformDisabled
          ? "Maintenance has already started. Turn maintenance mode off instead."
          : "No maintenance is scheduled.",
      });
    }
    clearMaintenanceTimer();
    res.json(await getSettings());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not cancel the scheduled maintenance." });
  }
}

// PUT /api/admin/maintenance/estimated-end { amount, unit } — "back online in
// about <amount> <unit> from now". Only while maintenance is on or scheduled, and
// it can be changed any number of times. Purely informational: it never turns
// maintenance off.
async function setEstimatedEnd(req, res) {
  try {
    const { seconds, error } = parseEstimate(req.body);
    if (error) return res.status(400).json({ error });
    const end = new Date(Date.now() + seconds * 1000);
    const s = await getSettings();
    if (!s.platformDisabled && !s.maintenanceScheduledAt) {
      return res.status(409).json({ error: "Maintenance isn't on or scheduled, so there's nothing to estimate." });
    }
    if (!s.platformDisabled && end <= s.maintenanceScheduledAt) {
      return res.status(400).json({ error: "The estimated end must be after maintenance starts." });
    }
    // Conditional, so it can't land after maintenance was turned off or cancelled meanwhile.
    const { count } = await prisma.settings.updateMany({
      where: { id: SINGLETON_ID, OR: [{ platformDisabled: true }, { maintenanceScheduledAt: { not: null } }] },
      data: { maintenanceEstimatedEndAt: end },
    });
    forgetCachedSettings();
    if (count === 0) {
      return res.status(409).json({ error: "Maintenance isn't on or scheduled, so there's nothing to estimate." });
    }
    res.json(await getSettings());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save the estimated end time." });
  }
}

// DELETE /api/admin/maintenance/estimated-end — removes the estimate (users then
// see no "back online" time). Fine to call when none is set.
async function clearEstimatedEnd(req, res) {
  try {
    await getSettings(); // make sure the row exists
    await prisma.settings.updateMany({ where: { id: SINGLETON_ID }, data: { maintenanceEstimatedEndAt: null } });
    forgetCachedSettings();
    res.json(await getSettings());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not clear the estimated end time." });
  }
}

module.exports = { getMaintenanceStatus, scheduleMaintenance, cancelScheduledMaintenance, setEstimatedEnd, clearEstimatedEnd };
