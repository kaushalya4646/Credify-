import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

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
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}