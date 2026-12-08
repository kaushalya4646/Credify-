// src/pages/NotificationsPage.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { timeAgo } from "../components/NotificationsMenu";
import HomeLink from "../components/HomeLink";

// Every notification for the signed-in user (any role), newest first.
export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/notifications?limit=100")
      .then(setItems)
      .catch((err) => setError(err.message || "Could not load notifications."));
  }, []);

  const unread = items ? items.filter((n) => !n.read).length : 0;

  async function markAllRead() {
    try {
      await api.put("/api/notifications/read-all");
      setItems((list) => list.map((n) => ({ ...n, read: true })));
    } catch (err) {
      setError(err.message || "Could not update notifications.");
    }
  }

  async function openItem(n) {
    if (!n.read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      try {
        await api.put(`/api/notifications/${n.id}/read`);
      } catch {
        // the list stays usable; it will show as unread again on reload
      }
    }
    if (n.link) navigate(n.link);
  }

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
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-500">
              {items ? (unread ? `${unread} unread` : "You're all caught up.") : " "}
            </p>
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Mark all read
            </button>
          )}
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}
        {!error && items === null && <p className="py-10 text-center text-sm text-slate-500">Loading notifications…</p>}
        {items?.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No notifications yet.
          </div>
        )}
        {items?.length > 0 && (
          <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  data-notification-id={n.id}
                  data-read={n.read}
                  onClick={() => openItem(n)}
                  className={`flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-slate-50 ${n.read ? "" : "bg-blue-50"}`}
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm text-slate-900 ${n.read ? "font-normal" : "font-semibold"}`}>{n.title}</span>
                    <span className="block text-sm text-slate-500">{n.detail}</span>
                    <span className="block text-xs text-slate-400 mt-0.5">{timeAgo(n.createdAt)}</span>
                  </span>
                  {n.link && <span className="text-slate-400" aria-hidden="true">›</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
