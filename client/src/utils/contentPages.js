import { useEffect, useState } from "react";
import { api } from "../api/client";

// Loads a public content page (about-us, privacy-policy, terms-of-service).
export function useContentPage(pageKey) {
  const [state, setState] = useState({ loading: true, error: "", lastUpdated: null, sections: [] });
  useEffect(() => {
    api
      .get(`/api/content/${pageKey}`)
      .then((page) => setState({ loading: false, error: "", lastUpdated: page.lastUpdated, sections: page.sections }))
      .catch((err) => setState((s) => ({ ...s, loading: false, error: err.message || "Could not load this page." })));
  }, [pageKey]);
  return state;
}

// "2026-01-01" -> "January 2026" (UTC, so it never shifts a day by time zone).
export function formatMonthYear(date) {
  if (!date) return "";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}
