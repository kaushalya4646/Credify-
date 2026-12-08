import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { api, setSessionActive } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Why this tab's session ended without the user logging out here (shown on the
  // login page), e.g. "You were signed out in another tab."
  const [endedReason, setEndedReason] = useState(null);

  const userRef = useRef(null); // for the storage handler below, which is set up once
  useEffect(() => {
    setSessionActive(!!user);
    userRef.current = user;
  }, [user]);

  // The session lives in localStorage, shared by every tab of the site. When
  // another tab logs out or signs in as someone else, follow it here too;
  // otherwise this tab keeps showing the old account while its requests go out
  // with no token (or another account's token).
  useEffect(() => {
    function onStorage(e) {
      if (e.storageArea !== localStorage) return;
      // Both keys: other tabs receive the two writes of a login or logout one at a
      // time, so react to each and act on whatever both say now. null: storage cleared.
      if (e.key !== null && e.key !== "credify_token" && e.key !== "credify_user") return;
      const token = localStorage.getItem("credify_token");
      let stored = null;
      try {
        stored = JSON.parse(localStorage.getItem("credify_user") || "null");
      } catch {
        // unreadable copy: treated as signed out below
      }
      if (token && stored) {
        setEndedReason(null);
        setUser(stored);
      } else {
        // A candidate or recruiter signed out elsewhere because maintenance started
        // goes to the maintenance page, like the tab that noticed it. (Checked once,
        // on the token's removal; the status check works without a session.)
        const role = userRef.current?.role;
        if (e.key !== "credify_user" && (role === "CANDIDATE" || role === "RECRUITER")) {
          api
            .get("/api/maintenance-status")
            .then((s) => {
              if (s.active) window.location.replace("/maintenance");
            })
            .catch(() => {});
        }
        setEndedReason("You were signed out in another tab. Please log in again.");
        setUser(null);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("credify_token");
    const storedUser = localStorage.getItem("credify_user");
    if (token && storedUser) {
      setUser(JSON.parse(storedUser));
      // The saved copy can be out of date (e.g. an admin renamed this user), so
      // refresh it from the server. A session whose role no longer matches, or
      // that the server no longer accepts, is signed out.
      api
        .get("/api/auth/me")
        .then((fresh) => {
          if (localStorage.getItem("credify_token") !== token) return; // signed out/in meanwhile
          const saved = JSON.parse(localStorage.getItem("credify_user") || "null");
          if (!saved || fresh.role !== saved.role) return logout();
          const next = { ...saved, ...fresh };
          localStorage.setItem("credify_user", JSON.stringify(next));
          setUser(next);
        })
        .catch((err) => {
          if ((err.status === 401 || err.status === 404) && localStorage.getItem("credify_token") === token) logout();
        });
    }
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function login(data) {
    localStorage.setItem("credify_token", data.token);
    localStorage.setItem("credify_user", JSON.stringify(data.user));
    setEndedReason(null);
    setUser(data.user);
  }

  // Merge changes (e.g. a new name from a profile page) into the signed-in user,
  // so every header shows them without signing in again.
  const updateUser = useCallback((changes) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...changes };
      if (JSON.stringify(next) === JSON.stringify(prev)) return prev;
      localStorage.setItem("credify_user", JSON.stringify(next));
      return next;
    });
  }, []);

  function logout() {
    localStorage.removeItem("credify_token");
    localStorage.removeItem("credify_user");
    setEndedReason(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, updateUser, endedReason }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}