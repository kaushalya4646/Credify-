// src/pages/AdminMySettingsPage.jsx
// The admin's own preferences (theme, notifications), inside the admin workspace.
// Personal only: saved to the signed-in admin's account like a candidate's or
// recruiter's Settings page (same API and components), never platform-wide. The
// platform's configuration is System Settings (/admin/settings).
import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import LogoutLink from "../components/LogoutLink";
import NotificationsMenu from "../components/NotificationsMenu";
import { useAuth } from "../context/AuthContext";
import HomeLink from "../components/HomeLink";
import AdminAccountNav from "../components/AdminAccountNav";
import {
  NOTIFICATION_SETTINGS,
  AppearanceSelector,
  NotificationPreferences,
  usePersonalSettings,
} from "../components/PersonalPreferences";
import { userInitials } from "../utils/userDisplay";

const navItems = [
  { label: "Dashboard", path: "/admin/dashboard" },
  { label: "Users", path: "/admin/users" },
  { label: "Career Roles", path: "/admin/career-roles" },
  { label: "Skills", path: "/admin/skills" },
  { label: "Assessments", path: "/admin/assessments" },
  { label: "Reports", path: "/admin/reports" },
  { label: "Feedback", path: "/admin/feedback" },
  { label: "Submissions", path: "/admin/marketing-submissions" },
  { label: "System Settings", path: "/admin/settings" },
];

// Assessment reminders are for candidates taking assessments; the rest apply to admins
// too (push notifications covers the in-app notifications admins get).
const ADMIN_NOTIFICATION_SETTINGS = NOTIFICATION_SETTINGS.filter(([key]) => key !== "assessmentReminders");
const SAVED_FIELDS = ["theme", ...ADMIN_NOTIFICATION_SETTINGS.map(([key]) => key)];

function AdminSidebar() {
  const location = useLocation();
  return (
    <aside className="lg:fixed lg:left-0 lg:top-0 lg:h-screen lg:flex lg:overflow-y-auto w-60 bg-white border-r border-slate-200 flex flex-col">
      <HomeLink className="px-6 pt-8 pb-6 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
            <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
          </svg>
        </div>
        <span className="text-2xl font-bold text-primary">Credify</span>
      </HomeLink>
      <p className="px-6 text-[11px] tracking-wide text-slate-500">ADMIN WORKSPACE</p>
      <nav className="flex-1 px-4 mt-4 space-y-1">
        {navItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium ${
                active ? "text-primary font-semibold" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <AdminAccountNav />
    </aside>
  );
}

export default function AdminMySettingsPage() {
  const { user } = useAuth();
  const { form, loadError, saving, error, savedMessage, update, save } = usePersonalSettings();

  // header dropdown state: 'help' | 'profile' | null
  const [openMenu, setOpenMenu] = useState(null);
  const menuRef = useRef(null);
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const toggleMenu = (name) => setOpenMenu((m) => (m === name ? null : name));
  const displayName = user?.name || "";
  const menuItem = "block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50";

  async function handleSave(e) {
    e.preventDefault();
    await save(SAVED_FIELDS);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminSidebar />
      <div className="lg:ml-60">
        <header className="bg-white border-b border-slate-200 px-10 py-7 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">My settings</h1>
            <p className="text-sm text-slate-500 mt-1">
              Your own preferences. They only change Credify for your account, not for other admins or users.
            </p>
          </div>
          <div className="flex items-center gap-4" ref={menuRef}>
            <div className="relative">
              <button aria-label="Help" onClick={() => toggleMenu("help")} className="text-gray-400 hover:text-gray-600">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.5-2.3 1.8-2.3 3.3" strokeLinecap="round" />
                  <circle cx="12" cy="17" r="0.6" fill="currentColor" />
                </svg>
              </button>
              {openMenu === "help" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <Link to="/admin/help-center" className={menuItem}>Manage help center</Link>
                  <Link to="/admin/privacy-policy" className={menuItem}>Manage privacy policy</Link>
                  <Link to="/admin/terms-of-service" className={menuItem}>Manage terms of service</Link>
                  <Link to="/admin/about-us" className={menuItem}>Manage about us</Link>
                  <Link to="/admin/feedback" className={menuItem}>Manage feedback</Link>
                </div>
              )}
            </div>
            <NotificationsMenu />
            <div className="relative">
              <button onClick={() => toggleMenu("profile")} className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-primary">
                  {userInitials(displayName)}
                </div>
                <span className="hidden text-sm font-medium text-gray-700 sm:block">{displayName}</span>
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {openMenu === "profile" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <Link to="/admin/profile" className={menuItem}>My Profile</Link>
                  <Link to="/admin/my-settings" className={menuItem}>My Settings</Link>
                  <div className="my-1 border-t border-gray-100" />
                  <LogoutLink className="block w-full text-left px-4 py-2 text-sm font-medium text-red-600 hover:bg-gray-50" />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="p-10">
          <div className="max-w-2xl mx-auto" data-testid="admin-my-settings">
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
                  <AppearanceSelector value={form.theme} onChange={(t) => update("theme", t)} />
                  <NotificationPreferences form={form} onChange={update} settings={ADMIN_NOTIFICATION_SETTINGS} />
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark disabled:opacity-60"
                    >
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                </form>

                <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                  Your name, password and two-step verification are on{" "}
                  <Link to="/admin/profile" className="font-semibold text-primary hover:underline">My Profile</Link>. Settings
                  for the whole platform are in{" "}
                  <Link to="/admin/settings" className="font-semibold text-primary hover:underline">System Settings</Link>.
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
