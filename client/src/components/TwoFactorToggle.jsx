import { useState } from "react";
import { api } from "../api/client";

// On/off switch for two-factor authentication (Settings and Admin Profile).
// Turning it on is immediate; turning it off asks for the current password first.
// `onChange(enabled)` reports the saved state. No <form> here: it can sit inside one.
export default function TwoFactorToggle({ enabled, onChange }) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function turnOn() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.put("/api/auth/2fa", { enabled: true });
      onChange(true);
      setMessage("Two-factor authentication is on. Next time you sign in, we'll email you a code.");
    } catch (err) {
      setError(err.message || "Could not turn on two-factor authentication.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    if (!password) return setError("Enter your password to confirm.");
    setBusy(true);
    setError("");
    try {
      await api.put("/api/auth/2fa", { enabled: false, password });
      onChange(false);
      setConfirming(false);
      setPassword("");
      setMessage("Two-factor authentication is off.");
    } catch (err) {
      setError(err.message || "Could not turn off two-factor authentication.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setConfirming(false);
    setPassword("");
    setError("");
  }

  return (
    <div data-testid="two-factor">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-900">Two-factor authentication</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {enabled ? "On: signing in also needs a code sent to your email." : "Off: add a code sent to your email when you sign in."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Two-factor authentication"
          disabled={busy || confirming}
          onClick={() => {
            setMessage("");
            setError("");
            if (enabled) setConfirming(true);
            else turnOn();
          }}
          className={`w-10 h-5.5 shrink-0 rounded-full relative transition-colors disabled:opacity-60 ${enabled ? "bg-green-600" : "bg-slate-300"}`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white transition-transform ${enabled ? "translate-x-4.5" : "translate-x-0"}`}
          />
        </button>
      </div>

      {confirming && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
          <label htmlFor="two-factor-password" className="block text-xs font-semibold text-amber-900">
            Enter your password to turn off two-factor authentication
          </label>
          <input
            id="two-factor-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setError("");
              setPassword(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault(); // don't submit a surrounding form
                turnOff();
              }
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={turnOff}
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60"
            >
              {busy ? "Turning off…" : "Turn off"}
            </button>
            <button type="button" onClick={cancel} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700">
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
      {message && <p role="status" className="mt-2 text-xs text-green-700">{message}</p>}
    </div>
  );
}
