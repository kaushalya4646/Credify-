import { Link, useLocation } from "react-router-dom";

// The "Your account" group at the bottom of the admin sidebar: the admin's own
// preferences, kept apart from the platform pages above it (System Settings
// changes Credify for everyone; My Settings only changes your own account).
// variant matches the two admin sidebar styles: "workspace" (px-4 nav, rounded-xl
// rows) and "compact" (px-2 heading, rounded-lg rows).
export default function AdminAccountNav({ variant = "workspace" }) {
  const { pathname } = useLocation();
  const active = pathname === "/admin/my-settings";
  const compact = variant === "compact";

  return (
    <div className={compact ? "mt-6 border-t border-gray-200 pt-4" : "mx-4 mb-6 mt-4 border-t border-slate-200 pt-4"}>
      <p
        className={
          compact
            ? "mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400"
            : "px-3 mb-1 text-[11px] tracking-wide text-slate-500"
        }
      >
        {compact ? "Your account" : "YOUR ACCOUNT"}
      </p>
      <Link
        to="/admin/my-settings"
        data-testid="admin-my-settings-link"
        aria-current={active ? "page" : undefined}
        className={
          compact
            ? `flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
                active ? "text-primary font-semibold" : "text-gray-600 hover:bg-gray-50"
              }`
            : `flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium ${
                active ? "text-primary font-semibold" : "text-slate-600 hover:bg-slate-50"
              }`
        }
      >
        My Settings
      </Link>
    </div>
  );
}
