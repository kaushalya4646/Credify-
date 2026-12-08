import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export const DASHBOARD_BY_ROLE = {
  CANDIDATE: "/candidate/dashboard",
  RECRUITER: "/recruiter/dashboard",
  ADMIN: "/admin/dashboard",
};

// The Credify logo in signed-in pages: takes a signed-in user to their own
// dashboard, and anyone else to the public home page. (The public landing page
// shows the logged-out navbar, so sending a signed-in user there looked like
// being asked to log in again.)
export default function HomeLink({ children, ...props }) {
  const { user } = useAuth();
  return (
    <Link to={DASHBOARD_BY_ROLE[user?.role] || "/"} aria-label="Credify home" {...props}>
      {children}
    </Link>
  );
}
