import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";

const POLL_MS = 60 * 1000;

export function timeAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// The bell in every page header: unread badge, latest notifications, links.
export default function NotificationsMenu() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const ref = useRef(null);

  const refreshCount = useCallback(() => {
    api
      .get("/api/notifications/unread-count")
      .then((d) => setCount(d.count))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, POLL_MS);
    return () => clearInterval(timer);
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setError("");
    try {
      setItems(await api.get("/api/notifications?limit=8"));
      refreshCount();
    } catch (err) {
      setError(err.message || "Could not load notifications.");
    }
  }

  async function openItem(n) {
    if (!n.read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setCount((c) => Math.max(0, c - 1));
      try {
        await api.put(`/api/notifications/${n.id}/read`);
      } catch {
        refreshCount();
      }
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  }

  async function markAllRead() {
    try {
      await api.put("/api/notifications/read-all");
      setItems((list) => list?.map((x) => ({ ...x, read: true })));
      setCount(0);
    } catch (err) {
      setError(err.message || "Could not update notifications.");
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={count ? `Notifications (${count} unread)` : "Notifications"}
        aria-expanded={open}
        onClick={toggle}
        className="relative text-gray-400 hover:text-gray-600"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M6 10a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 18a2 2 0 004 0" strokeLinecap="round" />
        </svg>
        {count > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -right-2 -top-1.5 h-4 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 w-80 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
          <div className="flex items-center justify-between px-4 py-2">
            <p className="text-sm font-semibold text-gray-900">Notifications</p>
            {count > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-semibold text-primary hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {error && <p className="border-t border-gray-100 px-4 py-3 text-sm text-red-600">{error}</p>}
            {!error && items === null && <p className="border-t border-gray-100 px-4 py-3 text-sm text-gray-500">Loading…</p>}
            {!error && items?.length === 0 && (
              <p className="border-t border-gray-100 px-4 py-6 text-center text-sm text-gray-500">You're all caught up.</p>
            )}
            {items?.map((n) => (
              <button
                key={n.id}
                type="button"
                data-notification-id={n.id}
                data-read={n.read}
                onClick={() => openItem(n)}
                className={`flex w-full items-start gap-2 border-t border-gray-100 px-4 py-2.5 text-left text-sm hover:bg-gray-50 ${n.read ? "" : "bg-blue-50"}`}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} aria-hidden="true" />
                <span className="min-w-0">
                  <span className={`block text-gray-900 ${n.read ? "font-normal" : "font-semibold"}`}>{n.title}</span>
                  <span className="block text-xs text-gray-500">{n.detail}</span>
                  <span className="block text-[11px] text-gray-400">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-gray-100 px-4 py-2 text-center text-sm font-semibold text-primary hover:underline"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
