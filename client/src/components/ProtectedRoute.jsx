import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LOGIN_NOTICE_KEY } from "../api/client";

const dashboardByRole = {
  CANDIDATE: "/candidate/dashboard",
  RECRUITER: "/recruiter/dashboard",
  ADMIN: "/admin/dashboard",
};

export default function ProtectedRoute({ children, role }) {
  const { user, loading, endedReason } = useAuth();

  if (loading) {
    return null; // still checking localStorage on startup, render nothing briefly
  }

  if (!user) {
    // Signed out from another tab: say so on the login page.
    if (endedReason) {
      try {
        sessionStorage.setItem(LOGIN_NOTICE_KEY, endedReason);
      } catch {
        // storage unavailable; the redirect still happens
      }
    }
    return <Navigate to="/login" replace />;
  }

  const allowedRoles = Array.isArray(role) ? role : role ? [role] : null;

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Logged in, but wrong role for this page — send them to their own dashboard instead of an error page.
    return <Navigate to={dashboardByRole[user.role] || "/"} replace />;
  }

  return children;
}