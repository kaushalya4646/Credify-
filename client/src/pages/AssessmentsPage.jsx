import { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import LogoutLink from "../components/LogoutLink";
import { useAuth } from "../context/AuthContext";
import { userInitials } from "../utils/userDisplay";
import { api } from "../api/client";

const navItems = [
  { label: "Dashboard", to: "/candidate/dashboard" },
  { label: "Career Role", to: "/candidate/career-role" },
  { label: "Skill Gaps", to: "/candidate/skill-gaps" },
  { label: "Browse Jobs", to: "/candidate/jobs" },
  { label: "My Profile", to: "/candidate/profile" },
];

const assessmentSubnav = [
  { label: "Technical assessments", to: "/candidate/assessments" },
  // No results index page: link to the list, but highlight on any result page.
  {
    label: "Assessment results",
    to: "/candidate/assessments",
    activePrefix: "/candidate/assessments/results/",
  },
];

const tabs = ["All", "Recommended", "Completed", "Not started"];

// Decorative only — there's no icon data in the backend, so cards cycle
// through these by their position in the list.
const iconPalette = [
  { bg: "#EFF6FF", fg: "#2563EB", glyph: "☕" },
  { bg: "#DCFCE7", fg: "#15803D", glyph: "🗄" },
  { bg: "#DCFCE7", fg: "#15803D", glyph: "☁" },
  { bg: "#FEF3C7", fg: "#B45309", glyph: "🐍" },
  { bg: "#EFF6FF", fg: "#2563EB", glyph: "⚛" },
  { bg: "#DCFCE7", fg: "#15803D", glyph: "🔧" },
];

// Turn raw API data into the card shape the UI renders.
function buildCards(assessments, attempts, selectedRole) {
  const requiredSkillIds = new Set(
    (selectedRole?.requiredSkills || []).map((s) => s.skillId),
  );

  return assessments.map((a, i) => {
    // attempts/me is ordered newest first, so this is the latest completed attempt.
    const attempt = attempts.find(
      (t) => t.assessmentId === a.id && t.status === "Completed",
    );

    let status = "Not started";
    if (attempt) status = "Completed";
    else if (requiredSkillIds.has(a.skillId)) status = "Recommended";

    const questionCount = a._count?.questions ?? 0;
    const tags = [
      a.difficulty,
      a.durationMinutes != null ? `${a.durationMinutes} mins` : null,
      `${questionCount} ${questionCount === 1 ? "question" : "questions"}`,
    ].filter(Boolean);

    return {
      id: a.id,
      name: a.title,
      desc: a.description || "No description provided.",
      status,
      tags,
      icon: iconPalette[i % iconPalette.length],
      action: attempt ? "View results" : "Start assessment",
      result: attempt
        ? {
            score: attempt.score,
            correct: attempt.correctCount,
            total: attempt.totalQuestions,
            attemptId: attempt.id,
          }
        : null,
    };
  });
}

const statusStyles = {
  "Not started": "bg-amber-50 text-amber-700",
  Completed: "bg-[#E8F5EE] text-[#15803D]",
  Recommended: "bg-blue-50 text-primary",
};

const notifications = [
  {
    title: "New assessment recommended",
    detail: "React Performance assessment is ready for you",
  },
  { title: "Skill verified", detail: "Your Python skill has been verified" },
  {
    title: "Data Analysis needs verification",
    detail: "Take an assessment to verify this skill",
  },
];

export default function AssessmentsPage() {
  const { user: currentUser } = useAuth(); // for the header name
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState("All");
  const [activeResult, setActiveResult] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [assessmentsData, attemptsData, selectedRole, settings] = await Promise.all([
          api.get("/api/assessments"),
          api.get("/api/assessments/attempts/me"),
          api.get("/api/career-roles/me/selected"),
          api.get("/api/settings/public"),
        ]);
        // With skill recommendations off, nothing is marked "Recommended".
        const roleForRecommendations = settings?.skillRecommendations ? selectedRole : null;
        setAssessments(
          buildCards(assessmentsData || [], attemptsData || [], roleForRecommendations),
        );
      } catch (err) {
        console.error("Failed to load assessments:", err);
        setError(err.message || "Could not load assessments.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // which header dropdown is open: 'help' | 'notifications' | 'profile' | null
  const [openMenu, setOpenMenu] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function toggleMenu(name) {
    setOpenMenu((m) => (m === name ? null : name));
  }

  const visible =
    tab === "All" ? assessments : assessments.filter((a) => a.status === tab);

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white px-4 py-6 lg:fixed lg:left-0 lg:top-0 lg:h-screen lg:flex lg:overflow-y-auto">
        <Link to="/" className="flex items-center gap-2 px-2">
          <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#2563EB" />
            <path
              d="M16 7l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9v-6z"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M12.8 16.2l2.4 2.4 4-4.4"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-xl font-bold leading-none tracking-tight text-primary">
            Credify
          </span>
        </Link>

        <p className="mb-2 mt-6 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Candidate workspace
        </p>

        <nav className="space-y-1">
          <Link
            to={navItems[0].to}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            {navItems[0].label}
          </Link>
          <Link
            to={navItems[1].to}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            {navItems[1].label}
          </Link>

          <div className="rounded-lg px-3 py-2.5 text-sm font-semibold text-primary">
            Assessments
          </div>
          <div className="ml-3 space-y-1 border-l border-gray-200 pl-3">
            {assessmentSubnav.map((item) => {
              const active = item.activePrefix
                ? pathname.startsWith(item.activePrefix)
                : pathname === item.to;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm ${
                    active
                      ? "font-semibold text-primary"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${active ? "bg-primary" : "bg-gray-300"}`}
                  />
                  {item.label}
                </Link>
              );
            })}
          </div>

          {navItems.slice(2).map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.label}
                to={item.to}
                className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
                  active ? "text-primary" : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col lg:ml-60">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4 lg:px-10">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">
              Technical Assessments
            </h1>
            <p className="text-sm text-gray-500">
              Complete assessments to verify your technical skills.
            </p>
          </div>
          <div className="flex items-center gap-4" ref={menuRef}>
            {/* Help dropdown */}
            <div className="relative">
              <button
                aria-label="Help"
                onClick={() => toggleMenu("help")}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path
                    d="M9.5 9a2.5 2.5 0 014.8 1c0 1.5-2.3 1.8-2.3 3.3"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="17" r="0.6" fill="currentColor" />
                </svg>
              </button>
              {openMenu === "help" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-60 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <Link
                    to="/help-center"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Visit help center
                  </Link>
                  <Link
                    to="/privacy-policy"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Privacy policy
                  </Link>
                  <Link
                    to="/terms-of-service"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Terms of service
                  </Link>
                  <Link
                    to="/about-us"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    About us
                  </Link>
                  <Link
                    to="/feedback"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Give feedback about Credify
                  </Link>
                </div>
              )}
            </div>

            {/* Notifications dropdown */}
            <div className="relative">
              <button
                aria-label="Notifications"
                onClick={() => toggleMenu("notifications")}
                className="relative text-gray-400 hover:text-gray-600"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path
                    d="M6 10a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path d="M10 18a2 2 0 004 0" strokeLinecap="round" />
                </svg>
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
              </button>
              {openMenu === "notifications" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <p className="px-4 py-2 text-sm font-semibold text-gray-900">
                    Notifications
                  </p>
                  <div className="max-h-64 overflow-y-auto">
                    {notifications.map((n) => (
                      <a
                        key={n.title}
                        href="#"
                        className="block border-t border-gray-100 px-4 py-2.5 text-sm hover:bg-gray-50"
                      >
                        <span className="block font-medium text-gray-900">
                          {n.title}
                        </span>
                        <span className="block text-xs text-gray-500">
                          {n.detail}
                        </span>
                      </a>
                    ))}
                  </div>
                  <Link
                    to="#"
                    className="block border-t border-gray-100 px-4 py-2 text-center text-sm font-semibold text-primary hover:underline"
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>

            {/* Profile dropdown */}
            <div className="relative">
              <button
                onClick={() => toggleMenu("profile")}
                className="flex items-center gap-2"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary">
                  {userInitials(currentUser?.name)}
                </div>
                <span className="hidden text-sm font-medium text-gray-700 sm:block">
                  {currentUser?.name}
                </span>
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    d="M6 9l6 6 6-6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {openMenu === "profile" && (
                <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
                  <Link
                    to="/candidate/profile"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    My Profile
                  </Link>
                  <Link
                    to="/settings"
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Settings
                  </Link>
                  <div className="my-1 border-t border-gray-100" />
                  <LogoutLink className="block w-full text-left px-4 py-2 text-sm font-medium text-red-600 hover:bg-gray-50" />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 space-y-6 px-6 py-8 lg:px-10">
          {/* Tabs */}
          <div className="flex flex-wrap gap-3">
            {tabs.map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${
                    active
                      ? "border-primary bg-primary text-white"
                      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>

          {/* Assessment cards */}
          <div className="grid gap-5 md:grid-cols-2">
            {visible.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-gray-200 bg-white p-6"
              >
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl"
                    style={{ backgroundColor: a.icon.bg, color: a.icon.fg }}
                  >
                    {a.icon.glyph}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-gray-900">{a.name}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles[a.status]}`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-500">{a.desc}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {a.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600"
                    >
                      {t}
                    </span>
                  ))}
                </div>

                {a.action === "View results" ? (
                  // Completed: view the latest result, or take it again
                  // through the same screen as a first attempt.
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setActiveResult(a)}
                      className="min-h-12 rounded-lg border border-primary text-sm font-semibold text-primary hover:bg-blue-50"
                    >
                      View results
                    </button>
                    <button
                      onClick={() =>
                        navigate(`/candidate/assessments/${a.id}/screen`)
                      }
                      className="min-h-12 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark"
                    >
                      Retake
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() =>
                      navigate(`/candidate/assessments/${a.id}/screen`)
                    }
                    className="mt-5 min-h-12 w-full rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark"
                  >
                    {a.action}
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <p className="col-span-2 py-10 text-center text-sm text-gray-500">
                Loading assessments…
              </p>
            )}
            {!loading && error && (
              <p className="col-span-2 py-10 text-center text-sm text-red-600">
                {error}
              </p>
            )}
            {!loading && !error && visible.length === 0 && (
              <p className="col-span-2 py-10 text-center text-sm text-gray-500">
                No assessments in &ldquo;{tab}&rdquo; right now.
              </p>
            )}
          </div>
        </main>
      </div>

      {/* Results modal */}
      {activeResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setActiveResult(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                {activeResult.name}
              </h2>
              <button
                onClick={() => setActiveResult(null)}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 flex items-center justify-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-primary/20">
                <span className="text-2xl font-bold text-primary">
                  {activeResult.result.score}%
                </span>
              </div>
            </div>

            <div className="mt-6 text-center text-sm">
              <p className="font-semibold text-gray-900">
                {activeResult.result.correct != null &&
                activeResult.result.total != null
                  ? `${activeResult.result.correct}/${activeResult.result.total}`
                  : "—"}
              </p>
              <p className="text-xs text-gray-500">Correct answers</p>
            </div>

            <Link
              to={`/candidate/assessments/results/${activeResult.result.attemptId}`}
              className="mt-6 block min-h-11 w-full rounded-lg bg-primary text-center text-sm font-semibold leading-[44px] text-white hover:bg-primary-dark"
            >
              View full breakdown
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
