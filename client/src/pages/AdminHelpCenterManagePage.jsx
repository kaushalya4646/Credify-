// AdminHelpCenterManagePage.jsx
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


// Server data -> the shape this page renders (faqs as { q, a }).
function toUi(categories) {
  return categories.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description || "",
    glyph: c.glyph || "",
    faqs: c.faqs.map((f) => ({ id: f.id, q: f.question, a: f.answer })),
  }));
}

export default function AdminHelpCenterManagePage() {
  const { user: currentUser } = useAuth(); // for the header name
  const [categories, setCategories] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [categoryModal, setCategoryModal] = useState(null); // { mode: 'add' | 'edit', data }
  const [faqModal, setFaqModal] = useState(null); // { mode: 'add' | 'edit', data }
  const [savedMessage, setSavedMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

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
      .get("/api/content/help-center")
      .then((d) => {
        const ui = toUi(d.categories);
        setCategories(ui);
        setSelectedId(ui[0]?.id ?? null);
      })
      .catch((err) => setError(err.message || "Could not load the Help Center."))
      .finally(() => setLoading(false));
  }, []);

  const selected = categories.find((c) => c.id === selectedId) || categories[0] || null;

  function flashSaved() {
    setSavedMessage("Saved.");
    setTimeout(() => setSavedMessage(""), 2500);
  }

  // Every change is saved straight away. The page then shows exactly what the
  // server returned; "Saved." only appears once that worked.
  async function run(request) {
    setBusy(true);
    setError("");
    setSavedMessage("");
    try {
      const d = await request();
      const ui = toUi(d.categories);
      setCategories(ui);
      flashSaved();
      return ui;
    } catch (err) {
      setError(err.message || "Something went wrong. Nothing was changed.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveCategory(form) {
    const body = { title: form.title, description: form.description, glyph: form.glyph };
    if (categoryModal.mode === "add") {
      const ui = await run(() => api.post("/api/admin/content/help-center/categories", body));
      if (!ui) return;
      setSelectedId(ui[ui.length - 1].id); // new categories go last
    } else {
      if (!(await run(() => api.put(`/api/admin/content/help-center/categories/${form.id}`, body)))) return;
    }
    setCategoryModal(null);
  }

  async function removeCategory(id) {
    const ui = await run(() => api.delete(`/api/admin/content/help-center/categories/${id}`));
    setConfirmingDelete(false);
    if (ui && selectedId === id) setSelectedId(ui[0]?.id ?? null);
  }

  function moveCategory(id, direction) {
    return run(() => api.put(`/api/admin/content/help-center/categories/${id}/move`, { direction }));
  }

  async function saveFaq(form) {
    const body = { question: form.q, answer: form.a };
    const ok = faqModal.mode === "add"
      ? await run(() => api.post(`/api/admin/content/help-center/categories/${selected.id}/faqs`, body))
      : await run(() => api.put(`/api/admin/content/help-center/faqs/${form.id}`, body));
    if (ok) setFaqModal(null);
  }

  function removeFaq(faqId) {
    return run(() => api.delete(`/api/admin/content/help-center/faqs/${faqId}`));
  }

  function moveFaq(faqId, direction) {
    return run(() => api.put(`/api/admin/content/help-center/faqs/${faqId}/move`, { direction }));
  }

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col lg:ml-60">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4 lg:px-10">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Manage Help Center</h1>
            <p className="text-sm text-gray-500">Edit the FAQ categories and questions shown on the public Help Center page.</p>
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

        <main className="flex-1 space-y-4 px-6 py-8 lg:px-10">
          {savedMessage && (
            <div role="status" className="rounded-lg bg-[#E8F5EE] px-4 py-2 text-sm font-medium text-[#15803D]">{savedMessage}</div>
          )}
          {error && !categoryModal && !faqModal && (
            <div role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700">{error}</div>
          )}
          {loading && <p className="py-10 text-center text-sm text-gray-500">Loading…</p>}

          {!loading && (
          <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Categories</h3>
                <button
                  onClick={() => { setError(""); setCategoryModal({ mode: "add", data: { title: "", description: "", glyph: "" } }); }}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  + Add
                </button>
              </div>
              <div className="space-y-1">
                {categories.map((c, i) => (
                  <div key={c.id} data-category-id={c.id} className="flex items-center gap-1">
                    <button
                      onClick={() => { setSelectedId(c.id); setConfirmingDelete(false); }}
                      className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium ${
                        selected && c.id === selected.id ? "bg-blue-50 text-primary" : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="w-5 text-center">{c.glyph || <span className="text-gray-300">•</span>}</span>
                      <span className="flex-1 truncate">{c.title}</span>
                      <span className="text-xs text-gray-400">{c.faqs.length}</span>
                    </button>
                    <button aria-label={`Move ${c.title} up`} onClick={() => moveCategory(c.id, "up")} disabled={busy || i === 0} className="px-1 text-xs font-semibold text-gray-500 disabled:opacity-30">↑</button>
                    <button aria-label={`Move ${c.title} down`} onClick={() => moveCategory(c.id, "down")} disabled={busy || i === categories.length - 1} className="px-1 text-xs font-semibold text-gray-500 disabled:opacity-30">↓</button>
                  </div>
                ))}
                {categories.length === 0 && <p className="py-4 text-center text-sm text-gray-500">No categories yet.</p>}
              </div>
            </div>

            {selected ? (
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-gray-900">{selected.glyph} {selected.title}</h2>
                  {selected.description && <p className="text-sm text-gray-500">{selected.description}</p>}
                  <p className="text-sm text-gray-500">{selected.faqs.length} question{selected.faqs.length !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => { setError(""); setCategoryModal({ mode: "edit", data: { id: selected.id, title: selected.title, description: selected.description, glyph: selected.glyph } }); }}
                    className="rounded-lg border border-primary px-3 py-1.5 text-xs font-semibold text-primary"
                  >
                    Edit category
                  </button>
                  {confirmingDelete ? (
                    <span className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                      <span className="text-xs text-red-700">
                        Delete{selected.faqs.length ? ` with ${selected.faqs.length} question${selected.faqs.length === 1 ? "" : "s"}` : ""}?
                      </span>
                      <button onClick={() => removeCategory(selected.id)} disabled={busy} className="text-xs font-semibold text-red-700 hover:underline">Yes, delete</button>
                      <button onClick={() => setConfirmingDelete(false)} className="text-xs font-semibold text-gray-600 hover:underline">Cancel</button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmingDelete(true)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600"
                    >
                      Delete category
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {selected.faqs.map((f, i) => (
                  <div key={f.id} data-faq-id={f.id} className="rounded-lg border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-gray-900">{f.q}</p>
                      <div className="flex shrink-0 gap-2">
                        <button aria-label="Move question up" onClick={() => moveFaq(f.id, "up")} disabled={busy || i === 0} className="text-xs font-semibold text-gray-500 disabled:opacity-30">↑</button>
                        <button aria-label="Move question down" onClick={() => moveFaq(f.id, "down")} disabled={busy || i === selected.faqs.length - 1} className="text-xs font-semibold text-gray-500 disabled:opacity-30">↓</button>
                        <button onClick={() => { setError(""); setFaqModal({ mode: "edit", data: f }); }} className="text-xs font-semibold text-primary hover:underline">Edit</button>
                        <button onClick={() => removeFaq(f.id)} disabled={busy} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>
                      </div>
                    </div>
                    <p className="mt-1 text-sm text-gray-600">{f.a}</p>
                  </div>
                ))}
                {selected.faqs.length === 0 && (
                  <p className="py-6 text-center text-sm text-gray-500">No questions in this category yet.</p>
                )}
              </div>

              <button
                onClick={() => { setError(""); setFaqModal({ mode: "add", data: { q: "", a: "" } }); }}
                className="mt-4 min-h-11 w-full rounded-lg border border-dashed border-gray-300 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                + Add question
              </button>
            </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">Add a category to get started.</div>
            )}
          </div>
          )}
        </main>
      </div>

      {categoryModal && (
        <Modal title={categoryModal.mode === "add" ? "Add category" : "Edit category"} onClose={() => setCategoryModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveCategory(categoryModal.data);
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="cat-title" className="mb-1.5 block text-xs font-semibold text-gray-700">Title</label>
              <input
                id="cat-title"
                value={categoryModal.data.title}
                onChange={(e) => setCategoryModal((m) => ({ ...m, data: { ...m.data, title: e.target.value } }))}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cat-description" className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
              <textarea
                id="cat-description"
                rows={2}
                value={categoryModal.data.description}
                onChange={(e) => setCategoryModal((m) => ({ ...m, data: { ...m.data, description: e.target.value } }))}
                placeholder="Shown on the category's card"
                className="w-full resize-none rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cat-glyph" className="mb-1.5 block text-xs font-semibold text-gray-700">Icon (emoji)</label>
              <input
                id="cat-glyph"
                value={categoryModal.data.glyph}
                onChange={(e) => setCategoryModal((m) => ({ ...m, data: { ...m.data, glyph: e.target.value } }))}
                placeholder="📁"
                className="w-24 rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
              <p className="mt-1 text-xs text-gray-500">Leave empty to use the page's built-in icon.</p>
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={busy} className="min-h-11 w-full rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">
              {busy ? "Saving…" : "Save"}
            </button>
          </form>
        </Modal>
      )}

      {faqModal && (
        <Modal title={faqModal.mode === "add" ? "Add question" : "Edit question"} onClose={() => setFaqModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveFaq(faqModal.data);
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="faq-q" className="mb-1.5 block text-xs font-semibold text-gray-700">Question</label>
              <input
                id="faq-q"
                value={faqModal.data.q}
                onChange={(e) => setFaqModal((m) => ({ ...m, data: { ...m.data, q: e.target.value } }))}
                className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="faq-a" className="mb-1.5 block text-xs font-semibold text-gray-700">Answer</label>
              <textarea
                id="faq-a"
                rows={4}
                value={faqModal.data.a}
                onChange={(e) => setFaqModal((m) => ({ ...m, data: { ...m.data, a: e.target.value } }))}
                className="w-full resize-none rounded-lg border border-gray-200 px-4 py-2.5 text-sm"
              />
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={busy} className="min-h-11 w-full rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60">
              {busy ? "Saving…" : "Save"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
