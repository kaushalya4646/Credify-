// Scheduled maintenance: delay limits (same as the server's) and countdown text.

export const DELAY_UNITS = [
  ["seconds", 1],
  ["minutes", 60],
  ["hours", 3600],
];
const MIN_DELAY_SECONDS = 10;
const MAX_DELAY_SECONDS = 12 * 60 * 60;

// Form values -> null if fine, or the message to show. Never adjusted to fit.
export function delayError(amountText, unit) {
  const amount = Number(amountText);
  if (amountText.trim() === "" || !Number.isInteger(amount) || amount < 1) {
    return "Enter the delay as a whole number greater than 0.";
  }
  const seconds = amount * DELAY_UNITS.find(([u]) => u === unit)[1];
  if (seconds < MIN_DELAY_SECONDS || seconds > MAX_DELAY_SECONDS) {
    return "Choose a delay between 10 seconds and 12 hours.";
  }
  return null;
}

// The estimated end: same rules minus the 12-hour limit (any positive whole number).
export function estimateError(amountText, unit) {
  const amount = Number(amountText);
  if (amountText.trim() === "" || !Number.isSafeInteger(amount) || amount < 1) {
    return "Enter the estimate as a whole number greater than 0.";
  }
  if (!DELAY_UNITS.some(([u]) => u === unit)) return "Choose a unit.";
  return null;
}

// "About how long until": 5000000 -> "1h 24m", 125000 -> "2m 05s", 9000 -> "9s".
// Over an hour, seconds are left out (rounded up to the minute).
export function formatApproxDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  if (total < 3600) return formatCountdown(ms);
  const minutes = Math.ceil(total / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}d ${h % 24}h`;
  }
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

// 3723000 -> "1h 02m 03s", 65000 -> "1m 05s", 9000 -> "9s".
export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`;
  if (m > 0) return `${m}m ${pad(s)}s`;
  return `${s}s`;
}

// A time in the viewer's local time, e.g. "2:30:15 PM" (with the date if it's not today).
export function formatStartTime(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  if (d.toDateString() === new Date().toDateString()) return time;
  return `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}, ${time}`;
}
