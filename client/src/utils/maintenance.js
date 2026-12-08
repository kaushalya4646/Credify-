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

// The start time in the viewer's local time, e.g. "2:30:15 PM".
export function formatStartTime(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
}
