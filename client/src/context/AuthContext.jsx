import { createContext, useContext, useState, useEffect, useCallback } from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("credify_token");
    const storedUser = localStorage.getItem("credify_user");
    if (token && storedUser) {
      setUser(JSON.parse(storedUser));
    }
    setLoading(false);
  }, []);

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