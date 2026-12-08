import { useState } from "react";
import { api } from "../api/client";
import { DELAY_UNITS, estimateError, formatApproxDuration, formatStartTime } from "../utils/maintenance";

// Admin Danger zone, while maintenance is scheduled or on: the optional "back
// online" estimate users see on the maintenance page. Set, change or clear it at
// any time; it never turns maintenance off by itself.
// endMs / remainingEndMs come from useMaintenanceStatus; onChanged(settings) runs
// after a successful change.
export default function MaintenanceEstimateControls({ endMs, remainingEndMs, onChanged }) {
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("hours");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setMessage("");
    const problem = estimateError(amount, unit);
    setError(problem || "");
    if (problem) return;
    setBusy(true);
    try {
      const s = await api.put("/api/admin/maintenance/estimated-end", { amount: Number(amount), unit });
      await onChanged(s);
      setMessage(endMs != null ? "Estimate updated." : "Estimate set. Users see it on the maintenance page.");
    } catch (err) {
      setError(err.message || "Could not save the estimate.");
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const s = await api.delete("/api/admin/maintenance/estimated-end");
      await onChanged(s);
      setMessage("Estimate cleared. Users see no end time.");
    } catch (err) {
      setError(err.message || "Could not clear the estimate.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate data-testid="maintenance-estimate-form" className="rounded-xl border border-red-200 bg-white p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-red-900">Estimated time maintenance will end (optional)</p>
        <p data-testid="admin-estimate-current" className="text-sm text-red-800">
          {endMs == null ? (
            "No estimate set: users see no end time."
          ) : remainingEndMs > 0 ? (
            <>Currently: back online around {formatStartTime(endMs)} (in about {formatApproxDuration(remainingEndMs)}).</>
          ) : (
            <>Currently: {formatStartTime(endMs)}, which has passed. Users see &ldquo;We&rsquo;ll be back online shortly.&rdquo;</>
          )}
        </p>
        <p className="text-xs text-red-700">For information only: maintenance still ends only when you turn it off.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="maintenanceEstimate" className="block text-xs font-semibold text-red-900 mb-1">Back online in</label>
          <input
            id="maintenanceEstimate"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setError(""); }}
            aria-invalid={!!error}
            aria-describedby="maintenanceEstimateHelp"
            className="w-28 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>
        <div>
          <label htmlFor="maintenanceEstimateUnit" className="block text-xs font-semibold text-red-900 mb-1">Unit</label>
          <select
            id="maintenanceEstimateUnit"
            value={unit}
            onChange={(e) => { setUnit(e.target.value); setError(""); }}
            className="px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
          >
            {DELAY_UNITS.map(([u]) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl border border-red-300 bg-white text-sm font-semibold text-red-700 disabled:opacity-60">
          {endMs == null ? "Set estimate" : "Update estimate"}
        </button>
        {endMs != null && (
          <button type="button" onClick={clear} disabled={busy} className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 disabled:opacity-60">
            Clear estimate
          </button>
        )}
      </div>
      <p id="maintenanceEstimateHelp" className="text-xs text-red-700">Counted from now.</p>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-red-800">{message}</p>}
    </form>
  );
}
