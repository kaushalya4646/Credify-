import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import HomeLink from "../components/HomeLink";

// Built-in icons for the original Help Center categories, by title. A category
// given an emoji on the admin page shows that instead.
const builtInIcons = [
  {
    title: "Getting started",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
        <path d="M9 12l2.2 2.2L15.5 10" />
      </svg>
    ),
  },
  {
    title: "Assessments",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    ),
  },
  {
    title: "Verification",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
      </svg>
    ),
  },
  {
    title: "For recruiters",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
    ),
  },
  {
    title: "Account & billing",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.5-6 8-6s8 2 8 6" />
      </svg>
    ),
  },
  {
    title: "Privacy & security",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 018 0v3" />
      </svg>
    ),
  },
];
const BUILT_IN_ICONS = Object.fromEntries(builtInIcons.map((c) => [c.title, c.icon]));
const DEFAULT_ICON = (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.5-2.3 1.8-2.3 3.3" />
    <circle cx="12" cy="17" r="0.6" fill="#2563eb" />
  </svg>
);

export default function HelpCenterPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Categories and FAQs are edited by admins on the "Manage Help Center" page.
  useEffect(() => {
    api
      .get("/api/content/help-center")
      .then((d) =>
        setCategories(
          d.categories.map((c) => ({
            id: c.id,
            title: c.title,
            desc: c.description || "",
            icon: c.glyph ? <span className="text-2xl leading-none">{c.glyph}</span> : BUILT_IN_ICONS[c.title] || DEFAULT_ICON,
            faqs: c.faqs,
          })),
        ),
      )
      .catch((err) => setLoadError(err.message || "Could not load help topics."))
      .finally(() => setLoading(false));
  }, []);

  // Search covers the categories and their questions and answers.
  const q = search.trim().toLowerCase();
  const matches = (text) => text.toLowerCase().includes(q);
  const faqGroups = categories
    .map((c) => ({
      ...c,
      categoryMatch: !q || matches(c.title) || matches(c.desc),
      faqs: !q || matches(c.title) || matches(c.desc) ? c.faqs : c.faqs.filter((f) => matches(f.question) || matches(f.answer)),
    }))
    .filter((c) => c.categoryMatch || c.faqs.length > 0);
  const visibleCategories = faqGroups;

  function showFaqs(category) {
    document.getElementById(`faq-${category.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-5 flex items-center justify-between lg:px-10">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        <HomeLink className="flex items-center gap-2">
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
          <span className="text-xl font-bold text-primary">Credify</span>
        </HomeLink>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 space-y-10">
        <div className="text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
              fill="none"
              stroke="#2563eb"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.5-2.3 1.8-2.3 3.3" />
              <circle cx="12" cy="17" r="0.6" fill="#2563eb" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            How can we help?
          </h1>
          <p className="text-sm text-slate-500">
            Search our help topics or browse a category below.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3">
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search help articles..."
            className="w-full border-none text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visibleCategories.map((c) => (
            <button
              key={c.id}
              data-category-card={c.id}
              onClick={() => showFaqs(c)}
              className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-primary transition-colors"
            >
              <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center mb-3">
                {c.icon}
              </div>
              <h3 className="font-semibold text-slate-900 mb-1">{c.title}</h3>
              <p className="text-sm text-slate-500">{c.desc}</p>
            </button>
          ))}
          {loading && (
            <p className="col-span-2 text-center text-sm text-slate-500 py-8">Loading help topics…</p>
          )}
          {loadError && (
            <p role="alert" className="col-span-2 text-center text-sm text-red-600 py-8">{loadError}</p>
          )}
          {!loading && !loadError && visibleCategories.length === 0 && (
            <p className="col-span-2 text-center text-sm text-slate-500 py-8">
              No help topics match &ldquo;{search}&rdquo;.
            </p>
          )}
        </div>

        {faqGroups.some((g) => g.faqs.length > 0) && (
          <section aria-label="Frequently asked questions" className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Frequently asked questions</h2>
            {faqGroups
              .filter((g) => g.faqs.length > 0)
              .map((g) => (
                <div key={g.id} id={`faq-${g.id}`} data-faq-group={g.id} className="scroll-mt-6">
                  <h3 className="text-sm font-semibold text-slate-500 mb-2">{g.title}</h3>
                  <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {g.faqs.map((f) => (
                      <details key={f.id} data-faq={f.id} className="group px-5 py-4">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-slate-900">
                          {f.question}
                          <span className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
                        </summary>
                        <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">{f.answer}</p>
                      </details>
                    ))}
                  </div>
                </div>
              ))}
          </section>
        )}

        <div className="flex flex-wrap gap-3 justify-center text-sm font-medium text-primary">
          <Link to="/privacy-policy" className="hover:underline">
            Privacy policy
          </Link>
          <span className="text-slate-300">·</span>
          <Link to="/terms-of-service" className="hover:underline">
            Terms of service
          </Link>
          <span className="text-slate-300">·</span>
          <Link to="/about-us" className="hover:underline">
            About us
          </Link>
        </div>

        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-6 text-center">
          <h3 className="font-semibold text-slate-900 mb-1">
            Still need help?
          </h3>
          <p className="text-sm text-slate-600 mb-4">
            Our support team usually replies within one business day.
          </p>
          <Link
            to="/contact"
            className="inline-flex px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark"
          >
            Contact support
          </Link>
        </div>
      </main>
    </div>
  );
}
