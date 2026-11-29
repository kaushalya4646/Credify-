// AdminFeedbackPage.jsx
import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import LogoutLink from "../components/LogoutLink";
import { useAuth } from "../context/AuthContext";
import { userInitials } from "../utils/userDisplay";
import { api } from "../api/client";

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

const notifications = [
  { title: "New recruiter signup pending review", detail: "TechVision Solutions awaits verification" },
  { title: "Content flagged for review", detail: "A candidate profile was flagged by the system" },
  { title: "Weekly platform report ready", detail: "View this week's growth and activity report" },
];

function AdminSidebar() {
  const location = useLocation();
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white px-4 py-6 lg:fixed lg:left-0 lg:top-0 lg:h-screen lg:flex lg:overflow-y-auto">
      <Link to="/" className="flex items-center gap-2 px-2">
        <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#2563EB" />
          <path d="M16 7l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9v-6z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12.8 16.2l2.4 2.4 4-4.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-xl font-bold leading-none tracking-tight text-primary">Credify</span>
      </Link>
      <p className="mb-2 mt-6 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        Admin workspace
      </p>
      <nav className="space-y-1">
        {navItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
                active ? "text-primary font-semibold" : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

// Same categories as the Feedback page.
const CATEGORIES = [
  "General feedback",
  "Bug report",
  "Feature request",
  "Assessment experience",
  "Something else",
];
const ROLE_LABELS = { CANDIDATE: "Candidate", RECRUITER: "Recruiter", ADMIN: "Admin" };

function Stars({ rating }) {
  return (
    <span aria-label={`${rating} out of 5 stars`} className="whitespace-nowrap text-base leading-none">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= rating ? "text-amber-400" : "text-gray-200"}>★</span>
      ))}
    </span>
  );
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function AdminFeedbackPage() {
  const { user: currentUser } = useAuth(); // for the header name
  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const latestRequest = useRef(0);

  const [openMenu, setOpenMenu] = useState(null);
  const menuRef = useRef(null);
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  function toggleMenu(name) {
    setOpenMenu((m) => (m === name ? null : name));
  }

  // Filters are applied by the API; ignore responses for older filter choices.
  useEffect(() => {
    const requestId = ++latestRequest.current;
    const params = new URLSearchParams();
    if (categoryFilter) params.set("category", categoryFilter);
    if (ratingFilter) params.set("rating", ratingFilter);
    const qs = params.toString();
    api
      .get(`/api/admin/feedback${qs ? `?${qs}` : ""}`)
      .then((data) => {
        if (requestId !== latestRequest.current) return;
        setFeedback(data || []);
        setError("");
      })
      .catch((err) => {
        if (requestId !== latestRequest.current) return;
        setError(err.message || "Could not load feedback.");
      })
      .finally(() => {
        if (requestId === latestRequest.current) setLoading(false);
      });
  }, [categoryFilter, ratingFilter]);

  const filtered = Boolean(categoryFilter || ratingFilter);
  const average = feedback.length ? feedback.reduce((s, f) => s + f.rating, 0) / feedback.length : null;

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col lg:ml-60">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4 lg:px-10">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Feedback</h1>
            <p className="text-sm text-gray-500">Feedback submitted by candidates, recruiters and admins through the Feedback page.</p>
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
                  <Link to="/admin/help-center" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Manage help center</Link>
                  <Link to="/admin/privacy-policy" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Manage privacy policy</Link>
                  <Link to="/admin/terms-of-service" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Manage terms of service</Link>
                  <Link to="/admin/about-us" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Manage about us</Link>
                  <Link to="/admin/feedback" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Manage feedback</Link>
                </div>
              )}
            </div>
            <div className="relative">
              <button aria-label="Notifications" onClick={() => toggleMenu("notifications")} className="relative text-gray-400 hover:text-gray-600">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M6 10a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M10 18a2 2 0 004 0" strokeLinecap="round" />
                </svg>
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
              </button>
              {openMenu === "notifications" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <p className="px-4 py-2 text-sm font-semibold text-gray-900">Notifications</p>
                  <div className="max-h-64 overflow-y-auto">
                    {notifications.map((n) => (
                      <a key={n.title} href="#" className="block border-t border-gray-100 px-4 py-2.5 text-sm hover:bg-gray-50">
                        <span className="block font-medium text-gray-900">{n.title}</span>
                        <span className="block text-xs text-gray-500">{n.detail}</span>
                      </a>
                    ))}
                  </div>
                  <Link to="#" className="block border-t border-gray-100 px-4 py-2 text-center text-sm font-semibold text-primary hover:underline">
                    View all notifications
                  </Link>
                </div>
              )}
            </div>
            <div className="relative">
              <button onClick={() => toggleMenu("profile")} className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary">{userInitials(currentUser?.name)}</div>
                <span className="hidden text-sm font-medium text-gray-700 sm:block">{currentUser?.name}</span>
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {openMenu === "profile" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <Link to="/admin/profile" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">My Profile</Link>
                  <Link to="/admin/settings" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Settings</Link>
                  <div className="my-1 border-t border-gray-100" />
                  <LogoutLink className="block w-full text-left px-4 py-2 text-sm font-medium text-red-600 hover:bg-gray-50" />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 space-y-6 px-6 py-8 lg:px-10">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <p className="text-sm text-gray-500">{filtered ? "Matching submissions" : "Total submissions"}</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">{loading ? "—" : feedback.length}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <p className="text-sm text-gray-500">Average rating{filtered ? " (filtered)" : ""}</p>
              <p className="mt-1 text-3xl font-bold text-gray-900">{average == null ? "—" : `${average.toFixed(1)}/5`}</p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Category"
                className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
              >
                <option value="">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
                aria-label="Rating"
                className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
              >
                <option value="">All ratings</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={String(n)}>{n} star{n === 1 ? "" : "s"}</option>
                ))}
              </select>
              {filtered && (
                <button
                  type="button"
                  onClick={() => { setCategoryFilter(""); setRatingFilter(""); }}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {loading ? (
              <p className="py-10 text-center text-sm text-gray-500">Loading feedback…</p>
            ) : error ? (
              <p className="py-10 text-center text-sm text-red-600">{error}</p>
            ) : feedback.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">
                {filtered ? "No feedback matches these filters." : "No feedback has been submitted yet."}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {feedback.map((f) => (
                  <li key={f.id} data-feedback-id={f.id} className="py-5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900">
                          {f.user.name}
                          <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            {ROLE_LABELS[f.user.role] || f.user.role}
                          </span>
                        </p>
                        <a href={`mailto:${f.user.email}`} className="text-xs text-primary hover:underline">
                          {f.user.email}
                        </a>
                      </div>
                      <div className="text-right">
                        <Stars rating={f.rating} />
                        <p className="mt-1 text-xs text-gray-500">{formatDate(f.createdAt)}</p>
                      </div>
                    </div>
                    <span className="mt-3 inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {f.category}
                    </span>
                    <p className="mt-2 whitespace-pre-line break-words text-sm text-gray-700">{f.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
