// The signed-in user's own preferences (GET/PUT /api/users/me/settings), shared by
// the personal Settings page (/settings) and the admin workspace's My Settings page
// (/admin/my-settings), so both load and save them the same way. Everything here
// belongs to the user's own account: nothing is platform-wide.
import { useState, useEffect } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export const NOTIFICATION_SETTINGS = [
  ["emailNotifications", "Email notifications", "Updates about your account sent to your email."],
  ["pushNotifications", "Push notifications", "Browser or app notifications for important updates."],
  ["assessmentReminders", "Assessment reminders", "Reminders about upcoming or incomplete assessments."],
  ["marketingEmails", "Marketing emails", "News, tips and product updates from Credify."],
];
const THEME_HINTS = { light: "Always light", dark: "Always dark", system: "Follows your device" };

export function PreferenceToggle({ on, onToggle, label }) {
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

// The Light / Dark / System choice. Applies across the app once saved.
export function AppearanceSelector({ value, onChange }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <h3 className="font-medium text-slate-900">Appearance</h3>
      <div className="flex gap-3">
        {["light", "dark", "system"].map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={value === t}
            onClick={() => onChange(t)}
            className={`flex-1 py-2.5 rounded-xl border text-sm font-medium ${
              value === t ? "border-primary bg-blue-50 text-primary" : "border-slate-300 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span className="block capitalize">{t}</span>
            <span className="block text-[11px] font-normal opacity-75">{THEME_HINTS[t]}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">Applies to every page once you save.</p>
    </div>
  );
}

// The notification switches; `settings` picks which of NOTIFICATION_SETTINGS to show.
export function NotificationPreferences({ form, onChange, settings = NOTIFICATION_SETTINGS }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <h3 className="font-medium text-slate-900">Notifications</h3>
      {settings.map(([key, label, description], i) => (
        <div key={key} className={`flex items-center justify-between ${i > 0 ? "border-t border-slate-100 pt-4" : ""}`}>
          <div>
            <p className="text-sm font-medium text-slate-900">{label}</p>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
          <PreferenceToggle on={form[key]} onToggle={() => onChange(key, !form[key])} label={label} />
        </div>
      ))}
    </div>
  );
}

// Loads the user's settings and saves the chosen fields. On save, the name shown in
// page headers and the app-wide theme update straight away (ThemeController).
export function usePersonalSettings() {
  const { updateUser } = useAuth();
  const [form, setForm] = useState(null); // { name, email, theme, twoFactorEnabled, ...notification flags }
  const [loadError, setLoadError] = useState("");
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

  // fields: the names of the form fields this page saves.
  async function save(fields) {
    setError("");
    setSavedMessage("");
    setSaving(true);
    try {
      const saved = await api.put("/api/users/me/settings", Object.fromEntries(fields.map((k) => [k, form[k]])));
      setForm(saved);
      updateUser({ name: saved.name, theme: saved.theme });
    } catch (err) {
      setSaving(false);
      setError(err.message || "Could not save your settings.");
      return false;
    }
    setSaving(false);
    setSavedMessage("Settings saved.");
    return true;
  }

  return { form, setForm, loadError, saving, error, setError, savedMessage, setSavedMessage, update, save };
}
