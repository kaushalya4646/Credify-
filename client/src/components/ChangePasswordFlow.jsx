import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";

const MIN_PASSWORD_LENGTH = 8;
const EMPTY_FORM = { currentPassword: "", newPassword: "", confirmPassword: "" };
const EMPTY_CODE = ["", "", "", "", "", ""];

function formatRemaining(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// Changing your password, confirmed by a code emailed to your sign-in address:
//   step 1: current + new password (POST /api/auth/change-password) -> a code is emailed
//   step 2: the 6-digit code (POST /api/auth/change-password/verify) -> password changed
// Used by the candidate and recruiter profiles, the admin profile and Settings.
// layout "stacked" (modals, cards) or "row" (three password fields side by side).
// onChanged(message) runs once the password has really changed.
export default function ChangePasswordFlow({ layout = "stacked", idPrefix = "pw", submitLabel = "Change password", onChanged }) {
  const [step, setStep] = useState("form"); // "form" | "code"
  const [form, setForm] = useState(EMPTY_FORM);
  const [pending, setPending] = useState(null); // { pendingToken, email, expiresAt }
  const [code, setCode] = useState(EMPTY_CODE);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const inputRefs = useRef([]);

  useEffect(() => {
    if (step !== "code") return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  const remaining = pending ? new Date(pending.expiresAt).getTime() - now : 0;
  const expired = Boolean(pending) && remaining <= 0;

  function startOver(message = "") {
    setStep("form");
    setPending(null);
    setCode(EMPTY_CODE);
    setNotice("");
    setError(message);
  }

  // ---- Step 1 ----
  async function submitPasswords(e) {
    e.preventDefault();
    setError("");
    const { currentPassword, newPassword, confirmPassword } = form;
    if (!currentPassword) return setError("Enter your current password.");
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (newPassword !== confirmPassword) return setError("The new passwords don't match.");
    setBusy(true);
    try {
      const result = await api.post("/api/auth/change-password", { currentPassword, newPassword });
      setForm(EMPTY_FORM); // the passwords aren't needed again
      setPending({ pendingToken: result.pendingToken, email: result.email, expiresAt: result.expiresAt });
      setCode(EMPTY_CODE);
      setNotice("");
      setNow(Date.now());
      setStep("code");
      setTimeout(() => inputRefs.current[0]?.focus(), 0);
    } catch (err) {
      setError(err.message || "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  // ---- Step 2 ----
  function handleChange(index, value) {
    if (!/^\d?$/.test(value)) return;
    setError("");
    const next = [...code];
    next[index] = value;
    setCode(next);
    if (value && index < 5) inputRefs.current[index + 1]?.focus();
  }
  function handleKeyDown(index, e) {
    if (e.key === "Backspace" && !code[index] && index > 0) inputRefs.current[index - 1]?.focus();
  }
  // Pasting the whole code into any box fills all six.
  function handlePaste(e) {
    const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (digits.length !== 6) return;
    e.preventDefault();
    setError("");
    setCode(digits.split(""));
    inputRefs.current[5]?.focus();
  }

  async function submitCode(e) {
    e.preventDefault();
    const entered = code.join("");
    if (entered.length !== 6) return setError("Enter all 6 digits of the code.");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post("/api/auth/change-password/verify", { pendingToken: pending.pendingToken, code: entered });
      startOver();
      onChanged?.(result.message || "Your password has been changed.");
    } catch (err) {
      if (err.code === "PASSWORD_CHANGE_EXPIRED") return startOver(err.message);
      setError(err.message || "Could not verify your code.");
      setCode(EMPTY_CODE);
      inputRefs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setResending(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post("/api/auth/change-password/resend", { pendingToken: pending.pendingToken });
      setPending((p) => ({ ...p, email: result.email, expiresAt: result.expiresAt }));
      setNow(Date.now());
      setCode(EMPTY_CODE);
      setNotice(result.message || "We've sent you a new code.");
      inputRefs.current[0]?.focus();
    } catch (err) {
      if (err.code === "PASSWORD_CHANGE_EXPIRED") return startOver(err.message);
      setError(err.message || "Could not send a new code.");
    } finally {
      setResending(false);
    }
  }

  const inputClass = "w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm";
  const buttonClass = "min-h-11 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-dark disabled:opacity-60";
  const errorEl = error && <p role="alert" data-testid="pw-error" className="text-sm text-red-600">{error}</p>;

  if (step === "code") {
    return (
      <form onSubmit={submitCode} noValidate data-testid="pw-code-step" className="space-y-4 max-w-md">
        <div>
          <p className="text-sm font-semibold text-slate-900">Check your email</p>
          <p className="text-sm text-slate-500">
            Enter the 6-digit code we sent to <span data-testid="pw-masked-email" className="font-semibold text-slate-900">{pending.email}</span> to confirm the change. Your password won't change until you do.
          </p>
        </div>
        <div>
          <div className="flex gap-2">
            {code.map((digit, i) => (
              <input
                key={i}
                ref={(el) => (inputRefs.current[i] = el)}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={handlePaste}
                maxLength={1}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1}`}
                className="w-11 h-12 text-center text-lg font-semibold rounded-xl border border-slate-300 focus:border-primary focus:outline-none"
              />
            ))}
          </div>
          <p data-testid="pw-countdown" className={`mt-2 text-xs ${expired ? "text-red-600" : "text-slate-500"}`}>
            {expired ? "Code expired. Request a new one below." : `Code expires in ${formatRemaining(remaining)}`}
          </p>
        </div>
        {errorEl}
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button type="submit" disabled={busy} className={`w-full ${buttonClass}`}>
          {busy ? "Confirming…" : "Confirm password change"}
        </button>
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">
            Didn't get a code?{" "}
            <button type="button" onClick={resend} disabled={resending} className="text-primary font-medium disabled:opacity-60">
              {resending ? "Sending…" : "Resend code"}
            </button>
          </span>
          <button type="button" onClick={() => startOver()} className="text-slate-500 hover:text-slate-700">
            Cancel
          </button>
        </div>
      </form>
    );
  }

  const fields = [
    ["currentPassword", "Current password", "current-password"],
    ["newPassword", "New password", "new-password"],
    ["confirmPassword", "Confirm new password", "new-password"],
  ].map(([field, label, autoComplete]) => (
    <div key={field}>
      <label htmlFor={`${idPrefix}-${field}`} className="block text-xs font-semibold text-slate-700 mb-1.5">{label}</label>
      <input
        id={`${idPrefix}-${field}`}
        type="password"
        autoComplete={autoComplete}
        value={form[field]}
        onChange={(e) => {
          setError("");
          setForm((f) => ({ ...f, [field]: e.target.value }));
        }}
        className={inputClass}
      />
    </div>
  ));
  const hint = <p className="text-xs text-slate-500">At least {MIN_PASSWORD_LENGTH} characters. We'll email you a code to confirm the change.</p>;

  if (layout === "row") {
    return (
      <form onSubmit={submitPasswords} noValidate data-testid="pw-form-step" className="grid grid-cols-3 gap-4 items-end">
        {fields}
        <div className="col-span-3 flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy} className={`px-6 ${buttonClass}`}>
            {busy ? "Sending code…" : submitLabel}
          </button>
          {hint}
          {errorEl}
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={submitPasswords} noValidate data-testid="pw-form-step" className="space-y-4">
      {fields}
      {hint}
      {errorEl}
      <button type="submit" disabled={busy} className={`w-full ${buttonClass}`}>
        {busy ? "Sending code…" : submitLabel}
      </button>
    </form>
  );
}
