// src/pages/SettingsPage.jsx
import { useNavigate } from "react-router-dom";
import ChangePasswordFlow from "../components/ChangePasswordFlow";
import TwoFactorToggle from "../components/TwoFactorToggle";
import HomeLink from "../components/HomeLink";
import {
  NOTIFICATION_SETTINGS,
  AppearanceSelector,
  NotificationPreferences,
  usePersonalSettings,
} from "../components/PersonalPreferences";

// Personal settings for any signed-in user (admins also have /admin/my-settings,
// inside their workspace, with the preferences that apply to them).
export default function SettingsPage() {
  const navigate = useNavigate();
  const { form, setForm, loadError, saving, error, setError, savedMessage, setSavedMessage, update, save } =
    usePersonalSettings();

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setSavedMessage("");
    if (!form.name.trim()) return setError("Full name can't be empty.");
    await save(["name", "theme", ...NOTIFICATION_SETTINGS.map(([key]) => key)]);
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
        <HomeLink className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
              <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-xl font-bold text-primary">Credify</span>
        </HomeLink>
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

              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="font-medium text-slate-900">Security</h3>
                <TwoFactorToggle
                  enabled={form.twoFactorEnabled}
                  onChange={(on) => setForm((f) => ({ ...f, twoFactorEnabled: on }))}
                />
                <p className="text-xs text-slate-500">Saved as soon as you switch it; you don't need to press Save changes.</p>
              </div>

              <NotificationPreferences form={form} onChange={update} />

              <AppearanceSelector value={form.theme} onChange={(t) => update("theme", t)} />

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

            <div className="mt-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-4" data-testid="settings-password">
              <div>
                <h3 className="font-medium text-slate-900">Change password</h3>
                <p className="text-xs text-slate-500">Changed on its own, separately from Save changes.</p>
              </div>
              <ChangePasswordFlow
                idPrefix="settings-pw"
                onChanged={(message) => {
                  setError("");
                  setSavedMessage(message);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
