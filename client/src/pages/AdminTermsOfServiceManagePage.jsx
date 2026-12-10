// AdminTermsOfServiceManagePage.jsx
import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import LogoutLink from "../components/LogoutLink";
import { api } from "../api/client";
import NotificationsMenu from "../components/NotificationsMenu";
import { useAuth } from "../context/AuthContext";
import HomeLink from "../components/HomeLink";
import AdminAccountNav from "../components/AdminAccountNav";
import Avatar from "../components/Avatar";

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


function AdminSidebar() {
  const location = useLocation();
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white px-4 py-6 lg:fixed lg:left-0 lg:top-0 lg:h-screen lg:flex lg:overflow-y-auto">
      <HomeLink className="flex items-center gap-2 px-2">
        <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#2563EB" />
          <path d="M16 7l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9v-6z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12.8 16.2l2.4 2.4 4-4.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-xl font-bold leading-none tracking-tight text-primary">Credify</span>
      </HomeLink>
      <p className="mb-2 mt-6 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        Admin workspace
      </p>
      <nav className="flex-1 space-y-1">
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
      <AdminAccountNav variant="compact" />
    </aside>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function AdminHeader({ openMenu, menuRef, toggleMenu, title, subtitle }) {
  const { user: currentUser } = useAuth(); // for the header name
  return (
    <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4 lg:px-10">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
        <p className="text-sm text-gray-500">{subtitle}</p>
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
        <NotificationsMenu />
        <div className="relative">
          <button onClick={() => toggleMenu("profile")} className="flex items-center gap-2">
            <Avatar name={currentUser?.name} avatarUrl={currentUser?.avatarUrl} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary" />
            <span className="hidden text-sm font-medium text-gray-700 sm:block">{currentUser?.name}</span>
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {openMenu === "profile" && (
            <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
              <Link to="/admin/profile" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">My Profile</Link>
              <Link to="/admin/my-settings" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">My Settings</Link>
              <div className="my-1 border-t border-gray-100" />
              <LogoutLink className="block w-full text-left px-4 py-2 text-sm font-medium text-red-600 hover:bg-gray-50" />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}


export default function AdminTermsOfServiceManagePage() {
  const [lastUpdated, setLastUpdated] = useState("");
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [dirty, setDirty] = useState(false); // local edits not published yet
  const [sectionModal, setSectionModal] = useState(null); // { mode, data }
  const [savedMessage, setSavedMessage] = useState("");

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

  useEffect(() => {
    api
      .get("/api/content/terms-of-service")
      .then((page) => {
        setLastUpdated(page.lastUpdated || new Date().toISOString().slice(0, 10));
        setSections(page.sections.map(({ id, heading, body }) => ({ id, heading, body })));
      })
      .catch((err) => setLoadError(err.message || "Could not load this page."))
      .finally(() => setLoading(false));
  }, []);

  // Local edits only change the draft; "Saved." is shown after a real publish.
  function markDirty() {
    setDirty(true);
    setSavedMessage("");
    setPublishError("");
  }

  function flashSaved() {
    setSavedMessage("Saved.");
    setTimeout(() => setSavedMessage(""), 2500);
  }

  function saveSection(form) {
    if (sectionModal.mode === "add") {
      setSections((prev) => [...prev, { id: "sec-" + Date.now(), heading: form.heading, body: form.body }]);
    } else {
      setSections((prev) => prev.map((s) => (s.id === form.id ? { ...s, heading: form.heading, body: form.body } : s)));
    }
    setSectionModal(null);
    markDirty();
  }

  function removeSection(id) {
    setSections((prev) => prev.filter((s) => s.id !== id));
    markDirty();
  }

  function moveSection(id, dir) {
    setSections((prev) => {
      const i = prev.findIndex((s) => s.id === id);
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    markDirty();
  }

  async function handlePublish() {
    setPublishing(true);
    setPublishError("");
    setSavedMessage("");
    try {
      const page = await api.put("/api/admin/content/terms-of-service", {
        lastUpdated,
        sections: sections.map(({ heading, body }) => ({ heading, body })),
      });
      setLastUpdated(page.lastUpdated);
      setSections(page.sections.map(({ id, heading, body }) => ({ id, heading, body })));
      setDirty(false);
      flashSaved();
    } catch (err) {
      setPublishError(err.message || "Could not publish. Your changes are still here; try again.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col lg:ml-60">
        <AdminHeader
          openMenu={openMenu}
          menuRef={menuRef}
          toggleMenu={toggleMenu}
          title="Manage Terms of Service"
          subtitle="Edit the sections shown on the public Terms of Service page."
        />

        <main className="flex-1 space-y-4 px-6 py-8 lg:px-10">
          {savedMessage && (
            <div role="status" className="rounded-lg bg-[#E8F5EE] px-4 py-2 text-sm font-medium text-[#15803D]">{savedMessage}</div>
          )}
          {publishError && (
            <div role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700">{publishError}</div>
          )}
          {dirty && !publishError && (
            <div data-testid="unpublished" className="rounded-lg bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800">
              Unpublished changes. Press "Publish changes" to make them live.
            </div>
          )}
          {loading && <p className="py-10 text-center text-sm text-gray-500">Loading…</p>}
          {loadError && <p role="alert" className="py-10 text-center text-sm text-red-600">{loadError}</p>}
          {!loading && !loadError && (
          <>

          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-6">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">Last updated</label>
              <input
                type="date"
                value={lastUpdated}
                onChange={(e) => {
                  setLastUpdated(e.target.value);
                  markDirty();
                }}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm"
              />
            </div>
            <button onClick={handlePublish} disabled={publishing} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">
              {publishing ? "Publishing…" : "Publish changes"}
            </button>
          </div>

          <div className="space-y-3">
            {sections.map((s, i) => (
              <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base font-semibold text-gray-900">{s.heading}</h3>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => moveSection(s.id, -1)} disabled={i === 0} className="text-xs font-semibold text-gray-500 disabled:opacity-30">↑</button>
                    <button onClick={() => moveSection(s.id, 1)} disabled={i === sections.length - 1} className="text-xs font-semibold text-gray-500 disabled:opacity-30">↓</button>
                    <button onClick={() => setSectionModal({ mode: "edit", data: s })} className="text-xs font-semibold text-primary hover:underline">Edit</button>
                    <button onClick={() => removeSection(s.id)} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>
                  </div>
                </div>
                <p className="mt-2 text-sm text-gray-600">{s.body}</p>
              </div>
            ))}
          </div>

          <button
            onClick={() => setSectionModal({ mode: "add", data: { heading: "", body: "" } })}
            className="min-h-11 w-full rounded-lg border border-dashed border-gray-300 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            + Add section
          </button>
          </>
          )}
        </main>
      </div>

      {sectionModal && (
        <Modal title={sectionModal.mode === "add" ? "Add section" : "Edit section"} onClose={() => setSectionModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSection(sectionModal.data);
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">Heading</label>
              <input
                value={sectionModal.data.heading}
                onChange={(e) => setSectionModal((m) => ({ ...m, data: { ...m.data, heading: e.target.value } }))}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">Body</label>
              <textarea
                rows={6}
                value={sectionModal.data.body}
                onChange={(e) => setSectionModal((m) => ({ ...m, data: { ...m.data, body: e.target.value } }))}
                className="w-full resize-none rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="min-h-11 w-full rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark">
              Save
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}