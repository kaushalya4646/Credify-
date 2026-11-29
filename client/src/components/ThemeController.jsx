import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";

// Applies the signed-in user's theme to <html> on every page: "dark" forces
// dark mode, "light" turns it off, "system" follows the OS setting live.
// Signed-out pages use light. Renders nothing.
export default function ThemeController() {
  const { user, loading, updateUser } = useAuth();
  const theme = user?.theme || "light";

  // Sessions saved before themes existed have no theme yet: fetch it once.
  useEffect(() => {
    if (user && !user.theme) {
      api
        .get("/api/users/me/settings")
        .then((s) => updateUser({ theme: s.theme }))
        .catch(() => {});
    }
  }, [user, updateUser]);

  useEffect(() => {
    if (loading) return; // keep what index.html applied until the user is known
    const root = document.documentElement;
    if (theme !== "system") {
      root.classList.toggle("dark", theme === "dark");
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => root.classList.toggle("dark", media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme, loading]);

  return null;
}
