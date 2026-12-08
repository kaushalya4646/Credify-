// Scheduled maintenance: an admin picks a delay, the start time is stored in
// Settings.maintenanceScheduledAt, and when it arrives maintenance mode turns on
// (Settings.platformDisabled), which signs out candidates and recruiters exactly
// as switching it on by hand does.
//
// Two things start it on time:
//  - a timer in this process, set when maintenance is scheduled and again on
//    startup from the stored time (so a restart mid-countdown doesn't lose it);
//  - getSettings() itself, which starts maintenance that's due before returning,
//    as a backstop if the timer didn't run.
const { getSettings } = require("./settings");

const MIN_DELAY_SECONDS = 10;
const MAX_DELAY_SECONDS = 12 * 60 * 60;
const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 };

// { amount, unit } from the admin -> { seconds } or { error }. Out-of-range
// values are rejected, never adjusted.
function parseDelay(body) {
  const { amount, unit } = body || {};
  if (!Object.hasOwn(UNIT_SECONDS, unit)) {
    return { error: "unit must be one of: seconds, minutes, hours." };
  }
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1) {
    return { error: "Enter the delay as a whole number greater than 0." };
  }
  const seconds = amount * UNIT_SECONDS[unit];
  if (seconds < MIN_DELAY_SECONDS || seconds > MAX_DELAY_SECONDS) {
    return { error: "Choose a delay between 10 seconds and 12 hours." };
  }
  return { seconds };
}

// { amount, unit } for the estimated end -> { seconds } or { error }. No upper
// limit, but it has to be a positive whole number of a real unit.
function parseEstimate(body) {
  const { amount, unit } = body || {};
  if (!Object.hasOwn(UNIT_SECONDS, unit)) {
    return { error: "unit must be one of: seconds, minutes, hours." };
  }
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1) {
    return { error: "Enter the estimate as a whole number greater than 0." };
  }
  const seconds = amount * UNIT_SECONDS[unit];
  if (Number.isNaN(new Date(Date.now() + seconds * 1000).getTime())) {
    return { error: "That's too far in the future." };
  }
  return { seconds };
}

let timer = null;

function clearMaintenanceTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

// Fires at the scheduled time. Reading the settings starts maintenance if it's
// due; if the timer fired a moment early (or the time was changed), it's set again.
function armMaintenanceTimer(at) {
  clearMaintenanceTimer();
  if (!at) return;
  timer = setTimeout(async () => {
    timer = null;
    try {
      const s = await getSettings();
      if (s.maintenanceScheduledAt) armMaintenanceTimer(s.maintenanceScheduledAt);
    } catch (err) {
      console.error("Could not start scheduled maintenance:", err);
      armMaintenanceTimer(new Date(Date.now() + 5000)); // try again shortly
    }
  }, Math.max(0, new Date(at).getTime() - Date.now()));
}

// On startup: carry on with a countdown stored before the restart. getSettings()
// starts maintenance right away if its time passed while the server was down.
async function resumeMaintenanceTimer() {
  const s = await getSettings();
  if (s.maintenanceScheduledAt) {
    armMaintenanceTimer(s.maintenanceScheduledAt);
    console.log(`Scheduled maintenance starts at ${s.maintenanceScheduledAt.toISOString()}.`);
  }
}

module.exports = {
  MIN_DELAY_SECONDS,
  MAX_DELAY_SECONDS,
  parseDelay,
  parseEstimate,
  armMaintenanceTimer,
  clearMaintenanceTimer,
  resumeMaintenanceTimer,
};
