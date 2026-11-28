// RecruiterProfilePage.jsx
import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import LogoutLink from "../components/LogoutLink";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";

const navItems = [
  { label: "Dashboard", path: "/recruiter/dashboard" },
  { label: "Find Candidates", path: "/recruiter/find-candidates" },
  { label: "Create Jobs", path: "/recruiter/jobs/create" },
  { label: "My Jobs", path: "/recruiter/jobs" },
  { label: "Saved Candidates", path: "/recruiter/saved-candidates" },
  { label: "My Profile", path: "/recruiter/profile" },
];

const notifications = [
  {
    title: "New application received",
    detail: "A candidate applied to Backend Engineer",
  },
  {
    title: "Candidate match found",
    detail: "Danee Smith matches 92% for Senior Frontend Engineer",
  },
  {
    title: "Job posting expiring soon",
    detail: "Frontend Engineer posting closes in 3 days",
  },
];

function RecruiterSidebar() {
  const location = useLocation();
  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-white border-r border-slate-200 flex flex-col">
      <div className="px-6 pt-8 pb-6 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
            <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
          </svg>
        </div>
        <span className="text-2xl font-bold text-primary">Credify</span>
      </div>
      <p className="px-6 text-[11px] tracking-wide text-slate-500">
        RECRUITER WORKSPACE
      </p>
      <nav className="flex-1 px-4 mt-4 space-y-1">
        {navItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium ${
                active
                  ? "text-primary font-semibold"
                  : "text-slate-600 hover:bg-slate-50"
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

function Modal({ title, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

const MIN_PASSWORD_LENGTH = 8;

function emptyPasswordForm() {
  return { currentPassword: "", newPassword: "", confirmPassword: "" };
}

// Which profile fields each edit modal covers.
const MODAL_FIELDS = {
  profile: ["name", "jobTitle", "companyName", "location"],
  recruiterInfo: ["name", "jobTitle", "companyName", "phone", "location", "experienceYears"],
  companyInfo: ["companyName", "industry", "companySize", "companyLocation", "companyWebsite"],
};
const MODAL_TITLES = {
  profile: "Edit profile",
  recruiterInfo: "Edit recruiter information",
  companyInfo: "Edit company information",
};
const FIELD_LABELS = {
  name: "Full name",
  jobTitle: "Job title",
  companyName: "Company",
  location: "Location",
  phone: "Phone",
  experienceYears: "Experience (years)",
  industry: "Industry",
  companySize: "Company size",
  companyLocation: "Company location",
  companyWebsite: "Website",
};
const FIELD_PLACEHOLDERS = {
  companySize: "e.g. 25–100 employees",
  companyWebsite: "e.g. www.example.com",
  experienceYears: "0–80",
};
const WIDE_FIELDS = ["experienceYears", "companyWebsite"];

function initials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

// Websites are stored as typed; add a scheme for the link if there isn't one.
function websiteHref(url) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default function RecruiterProfilePage() {
  const [openModal, setOpenModal] = useState(null); // 'profile' | 'recruiterInfo' | 'companyInfo' | null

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

  const [data, setData] = useState(null); // profile + stats from the API
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({});
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState(emptyPasswordForm());
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    api
      .get("/api/recruiter/me/profile")
      .then(setData)
      .catch((err) => {
        console.error("Failed to load profile:", err);
        setLoadError(err.message || "Could not load your profile.");
      })
      .finally(() => setLoading(false));
  }, []);

  function openEditor(name) {
    setForm(
      Object.fromEntries(
        MODAL_FIELDS[name].map((f) => [f, data[f] == null ? "" : String(data[f])]),
      ),
    );
    setModalError("");
    setOpenModal(name);
  }

  function updateForm(field, value) {
    setModalError("");
    setForm((f) => ({ ...f, [field]: value }));
  }

  // Sends only the fields the open modal covers; "" clears a field.
  async function saveModal(e) {
    e.preventDefault();
    const body = {};
    for (const field of MODAL_FIELDS[openModal]) {
      const value = form[field].trim();
      if (field === "name" && !value) return setModalError("Full name can't be empty.");
      if (field === "experienceYears") {
        if (value === "") {
          body.experienceYears = null;
        } else {
          const years = Number(value);
          if (!Number.isInteger(years) || years < 0 || years > 80) {
            return setModalError("Experience must be a whole number of years from 0 to 80.");
          }
          body.experienceYears = years;
        }
      } else {
        body[field] = value;
      }
    }
    setSaving(true);
    try {
      setData(await api.put("/api/recruiter/me/profile", body));
      setOpenModal(null);
    } catch (err) {
      setModalError(err.message || "Could not save your changes.");
    } finally {
      setSaving(false);
    }
  }

  // Same checks as the candidate profile's password form.
  async function changePassword(e) {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    const { currentPassword, newPassword, confirmPassword } = passwordForm;
    if (!currentPassword) return setPasswordError("Enter your current password.");
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return setPasswordError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (newPassword !== confirmPassword) return setPasswordError("The new passwords don't match.");
    setChangingPassword(true);
    try {
      await api.post("/api/auth/change-password", { currentPassword, newPassword });
      setPasswordForm(emptyPasswordForm());
      setPasswordSuccess("Your password has been changed.");
    } catch (err) {
      setPasswordError(err.message || "Could not change your password.");
    } finally {
      setChangingPassword(false);
    }
  }

  const displayName = data?.name || "";
  // Keep the signed-in user's name (used in every page header) in step with this profile.
  const { updateUser } = useAuth();
  const profileName = data?.name;
  useEffect(() => {
    if (profileName) updateUser({ name: profileName });
  }, [profileName, updateUser]);

  return (
    <div className="min-h-screen bg-slate-50">
      <RecruiterSidebar />
      <div className="ml-60">
        <header className="bg-white border-b border-slate-200 px-10 py-7 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              Recruiter Profile
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage your recruiter identity and company details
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
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-primary">
                  {initials(displayName)}
                </div>
                <span className="hidden text-sm font-medium text-gray-700 sm:block">
                  {displayName}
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
                    to="/recruiter/profile"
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

        <main className="p-10 space-y-6">
          {loading && <p className="py-10 text-center text-sm text-slate-500">Loading your profile…</p>}
          {!loading && loadError && <p className="py-10 text-center text-sm text-red-600">{loadError}</p>}

          {!loading && data && (
            <>
              <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-between">
                <div className="flex items-center gap-5">
                  <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center text-2xl font-semibold text-primary">
                    {initials(data.name)}
                  </div>
                  <div>
                    <h2 className="text-2xl font-semibold text-slate-900 mb-1">{data.name}</h2>
                    <p className="text-slate-500">{data.jobTitle || "Job title not added"}</p>
                    {(data.companyName || data.location) && (
                      <p className="text-sm text-slate-500">
                        {[data.companyName, data.location].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => openEditor("profile")}
                  className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark"
                >
                  Edit profile
                </button>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <section aria-label="Recruiter information" className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="font-medium text-slate-900">Recruiter information</h3>
                    <button
                      onClick={() => openEditor("recruiterInfo")}
                      className="px-3 py-1.5 rounded-lg border border-primary text-primary text-xs font-semibold"
                    >
                      Edit information
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-5 text-sm">
                    <InfoItem label="Full name" value={data.name} />
                    <InfoItem label="Job title" value={data.jobTitle} />
                    <InfoItem label="Company" value={data.companyName} />
                    <InfoItem label="Work email" value={data.email} accent />
                    <InfoItem label="Phone" value={data.phone} />
                    <InfoItem label="Location" value={data.location} />
                    <InfoItem
                      label="Experience"
                      value={data.experienceYears == null ? null : `${data.experienceYears} year${data.experienceYears === 1 ? "" : "s"}`}
                      wide
                    />
                  </div>
                </section>

                <section aria-label="Company information" className="bg-white rounded-2xl border border-slate-200 p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="font-medium text-slate-900">Company information</h3>
                    <button
                      onClick={() => openEditor("companyInfo")}
                      className="px-3 py-1.5 rounded-lg border border-primary text-primary text-xs font-semibold"
                    >
                      Edit information
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-5 text-sm">
                    <InfoItem label="Company name" value={data.companyName} />
                    <InfoItem label="Industry" value={data.industry} />
                    <InfoItem label="Company size" value={data.companySize} />
                    <InfoItem label="Location" value={data.companyLocation} />
                    <div className="col-span-2">
                      <p className="text-xs text-slate-500 mb-1">Website</p>
                      {data.companyWebsite ? (
                        <a
                          href={websiteHref(data.companyWebsite)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-primary hover:underline break-all"
                        >
                          {data.companyWebsite}
                        </a>
                      ) : (
                        <p className="text-slate-400">Not provided</p>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              <div className="grid grid-cols-4 gap-6">
                {[
                  [data.stats.activeJobs, "Active jobs"],
                  [data.stats.savedCandidates, "Saved candidates"],
                  [data.stats.candidatesContacted, "Candidates contacted"],
                  [data.stats.applicationsReceived, "Applications received"],
                ].map(([num, label]) => (
                  <div
                    key={label}
                    className="bg-white rounded-2xl border border-slate-200 p-6 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-3xl font-bold text-slate-900">{num}</p>
                      <p className="text-sm text-slate-500 mt-1">{label}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-primary">
                      ●
                    </div>
                  </div>
                ))}
              </div>

              <section aria-label="Password and security" className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="font-medium text-slate-900">Password &amp; security</h3>
                <p className="text-sm text-slate-500 mb-5">Change the password you use to sign in.</p>
                <form onSubmit={changePassword} className="grid grid-cols-3 gap-4 items-end">
                  {[
                    ["currentPassword", "Current password", "current-password"],
                    ["newPassword", "New password", "new-password"],
                    ["confirmPassword", "Confirm new password", "new-password"],
                  ].map(([field, label, autoComplete]) => (
                    <div key={field}>
                      <label htmlFor={field} className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {label}
                      </label>
                      <input
                        id={field}
                        type="password"
                        autoComplete={autoComplete}
                        value={passwordForm[field]}
                        onChange={(e) => {
                          setPasswordError("");
                          setPasswordSuccess("");
                          setPasswordForm((f) => ({ ...f, [field]: e.target.value }));
                        }}
                        className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                  ))}
                  <div className="col-span-3 flex items-center gap-4">
                    <button
                      type="submit"
                      disabled={changingPassword}
                      className="px-6 min-h-11 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-dark disabled:opacity-60"
                    >
                      {changingPassword ? "Changing…" : "Change password"}
                    </button>
                    <p className="text-xs text-slate-500">At least {MIN_PASSWORD_LENGTH} characters.</p>
                    {passwordError && <p role="alert" className="text-sm text-red-600">{passwordError}</p>}
                    {passwordSuccess && <p role="status" className="text-sm text-green-700">{passwordSuccess}</p>}
                  </div>
                </form>
              </section>
            </>
          )}
        </main>
      </div>

      {openModal && (
        <Modal
          title={MODAL_TITLES[openModal]}
          onClose={() => setOpenModal(null)}
        >
          {/* noValidate: our own messages instead of the browser's number-range tooltip. */}
          <form onSubmit={saveModal} noValidate className="space-y-4">
            <div className={openModal === "profile" ? "space-y-4" : "grid grid-cols-2 gap-4"}>
              {MODAL_FIELDS[openModal].map((field) => (
                <div
                  key={field}
                  className={openModal !== "profile" && WIDE_FIELDS.includes(field) ? "col-span-2" : ""}
                >
                  <label htmlFor={`edit-${field}`} className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {FIELD_LABELS[field]}
                  </label>
                  <input
                    id={`edit-${field}`}
                    type={field === "experienceYears" ? "number" : "text"}
                    min={field === "experienceYears" ? 0 : undefined}
                    max={field === "experienceYears" ? 80 : undefined}
                    value={form[field]}
                    placeholder={FIELD_PLACEHOLDERS[field] || ""}
                    onChange={(e) => updateForm(field, e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              ))}
            </div>
            {openModal === "recruiterInfo" && (
              <div>
                <p className="block text-xs font-semibold text-slate-700 mb-1.5">Work email</p>
                <p className="px-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">{data.email}</p>
                <p className="mt-1 text-xs text-slate-500">This is your sign-in email and can't be changed here.</p>
              </div>
            )}
            {modalError && <p role="alert" className="text-sm text-red-600">{modalError}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-11 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-dark disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function InfoItem({ label, value, accent = false, wide = false }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      {value != null && value !== "" ? (
        <p className={`font-semibold ${accent ? "text-primary" : "text-slate-900"} break-words`}>{value}</p>
      ) : (
        <p className="text-slate-400">Not provided</p>
      )}
    </div>
  );
}
