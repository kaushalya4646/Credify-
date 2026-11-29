// src/pages/SettingsPage.jsx
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import TwoFactorToggle from "../components/TwoFactorToggle";

const MIN_PASSWORD_LENGTH = 8;
const NOTIFICATION_SETTINGS = [
  ["emailNotifications", "Email notifications", "Updates about your account sent to your email."],
  ["pushNotifications", "Push notifications", "Browser or app notifications for important updates."],
  ["assessmentReminders", "Assessment reminders", "Reminders about upcoming or incomplete assessments."],
  ["marketingEmails", "Marketing emails", "News, tips and product updates from Credify."],
];
const THEME_HINTS = { light: "Always light", dark: "Always dark", system: "Follows your device" };
const emptyPasswords = { current: "", next: "", confirm: "" };

function Toggle({ on, onToggle, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`w-10 h-5.5 rounded-full relative transition-colors ${on ? "bg-green-600" : "bg-slate-300"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white transition-transform ${on ? "translate-x-4.5" : "translate-x-0"}`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const { updateUser } = useAuth();

  const [form, setForm] = useState(null); // { name, email, theme, ...notification flags }
  const [loadError, setLoadError] = useState("");
  const [passwords, setPasswords] = useState(emptyPasswords);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    api
      .get("/api/users/me/settings")
      .then(setForm)
      .catch((err) => setLoadError(err.message || "Could not load your settings."));
  }, []);

  function update(field, value) {
    setError("");
    setSavedMessage("");
    setForm((f) => ({ ...f, [field]: value }));
  }

  function updatePassword(field, value) {
    setError("");
    setSavedMessage("");
    setPasswords((p) => ({ ...p, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setSavedMessage("");
    if (!form.name.trim()) return setError("Full name can't be empty.");

    // The password is only changed if any password field was filled in.
    const changingPassword = Boolean(passwords.current || passwords.next || passwords.confirm);
    if (changingPassword) {
      if (!passwords.current) return setError("Enter your current password to change it.");
      if (passwords.next.length < MIN_PASSWORD_LENGTH) {
        return setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      }
      if (passwords.next !== passwords.confirm) return setError("The new passwords don't match.");
    }

    setSaving(true);
    try {
      const saved = await api.put("/api/users/me/settings", {
        name: form.name,
        theme: form.theme,
        ...Object.fromEntries(NOTIFICATION_SETTINGS.map(([key]) => [key, form[key]])),
      });
      setForm(saved);
      // Every page's header name and the app-wide theme update straight away.
      updateUser({ name: saved.name, theme: saved.theme });
    } catch (err) {
      setSaving(false);
      return setError(err.message || "Could not save your settings.");
    }

    if (changingPassword) {
      try {
        await api.post("/api/auth/change-password", {
          currentPassword: passwords.current,
          newPassword: passwords.next,
        });
        setPasswords(emptyPasswords);
      } catch (err) {
        setSaving(false);
        return setError(`Your settings were saved, but your password wasn't changed: ${err.message || "something went wrong."}`);
      }
    }

    setSaving(false);
    setSavedMessage(changingPassword ? "Settings saved and password changed." : "Settings saved.");
  }

  const inputClass = "w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-5 flex items-center justify-between lg:px-10">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
              <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-xl font-bold text-primary">Credify</span>
        </Link>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Settings</h1>
            <p className="text-sm text-slate-500">Manage your account, notifications and appearance.</p>
          </div>
        </div>

        {!form && !loadError && <p className="py-10 text-center text-sm text-slate-500">Loading your settings…</p>}
        {loadError && <p className="py-10 text-center text-sm text-red-600">{loadError}</p>}

        {form && (
          <>
            {savedMessage && (
              <div role="status" className="mb-6 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3">
                {savedMessage}
              </div>
            )}
            {error && (
              <div role="alert" className="mb-6 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} noValidate className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <h3 className="font-medium text-slate-900">Account</h3>
                <div>
                  <label htmlFor="settings-name" className="block text-xs font-semibold text-slate-700 mb-1.5">Full name</label>
                  <input id="settings-name" value={form.name} onChange={(e) => update("name", e.target.value)} className={inputClass} />
                </div>
                <div>
                  <p className="block text-xs font-semibold text-slate-700 mb-1.5">Email</p>
                  <p data-testid="settings-email" className="px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600">{form.email}</p>
                  <p className="mt-1 text-xs text-slate-500">This is your sign-in email and can't be changed here.</p>
                </div>

                <div className="border-t border-slate-100 pt-4 space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">Change password</h4>
                    <p className="text-xs text-slate-500">Leave these empty to keep your current password.</p>
                  </div>
                  <div>
                    <label htmlFor="settings-current" className="block text-xs font-semibold text-slate-700 mb-1.5">Current password</label>
                    <input id="settings-current" type="password" autoComplete="current-password" value={passwords.current} onChange={(e) => updatePassword("current", e.target.value)} className={inputClass} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="settings-next" className="block text-xs font-semibold text-slate-700 mb-1.5">New password</label>
                      <input id="settings-next" type="password" autoComplete="new-password" value={passwords.next} onChange={(e) => updatePassword("next", e.target.value)} className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="settings-confirm" className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm new password</label>
                      <input id="settings-confirm" type="password" autoComplete="new-password" value={passwords.confirm} onChange={(e) => updatePassword("confirm", e.target.value)} className={inputClass} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="font-medium text-slate-900">Security</h3>
                <TwoFactorToggle
                  enabled={form.twoFactorEnabled}
                  onChange={(on) => setForm((f) => ({ ...f, twoFactorEnabled: on }))}
                />
                <p className="text-xs text-slate-500">Saved as soon as you switch it; you don't need to press Save changes.</p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h3 className="font-medium text-slate-900">Notifications</h3>
                {NOTIFICATION_SETTINGS.map(([key, label, description], i) => (
                  <div key={key} className={`flex items-center justify-between ${i > 0 ? "border-t border-slate-100 pt-4" : ""}`}>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{label}</p>
                      <p className="text-xs text-slate-500">{description}</p>
                    </div>
                    <Toggle on={form[key]} onToggle={() => update(key, !form[key])} label={label} />
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h3 className="font-medium text-slate-900">Appearance</h3>
                <div className="flex gap-3">
                  {["light", "dark", "system"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={form.theme === t}
                      onClick={() => update("theme", t)}
                      className={`flex-1 py-2.5 rounded-xl border text-sm font-medium ${
                        form.theme === t
                          ? "border-primary bg-blue-50 text-primary"
                          : "border-slate-300 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block capitalize">{t}</span>
                      <span className="block text-[11px] font-normal opacity-75">{THEME_HINTS[t]}</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">Applies to every page once you save.</p>
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="px-6 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
