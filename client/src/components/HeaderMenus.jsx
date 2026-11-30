import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import LogoutLink from "./LogoutLink";
import NotificationsMenu from "./NotificationsMenu";
import { useAuth } from "../context/AuthContext";
import { userInitials } from "../utils/userDisplay";

const PROFILE_PATHS = { CANDIDATE: "/candidate/profile", RECRUITER: "/recruiter/profile", ADMIN: "/admin/profile" };

const HELP_LINKS = [
  ["/help-center", "Visit help center"],
  ["/privacy-policy", "Privacy policy"],
  ["/terms-of-service", "Terms of service"],
  ["/about-us", "About us"],
  ["/feedback", "Give feedback about Credify"],
];

// The right-hand side of a signed-in page header: help menu, notification bell and
// the profile menu (My Profile / Settings / Log out) with the signed-in user's name.
export default function HeaderMenus() {
  const { user } = useAuth();
  const [openMenu, setOpenMenu] = useState(null); // 'help' | 'profile' | null
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggle = (name) => setOpenMenu((m) => (m === name ? null : name));
  const name = user?.name || "";
  const itemClass = "block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50";

  return (
    <div className="flex items-center gap-4" ref={ref}>
      <div className="relative">
        <button aria-label="Help" onClick={() => toggle("help")} className="text-gray-400 hover:text-gray-600">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9a2.5 2.5 0 014.8 1c0 1.5-2.3 1.8-2.3 3.3" strokeLinecap="round" />
            <circle cx="12" cy="17" r="0.6" fill="currentColor" />
          </svg>
        </button>
        {openMenu === "help" && (
          <div className="absolute right-0 top-full z-20 mt-2 w-60 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
            {HELP_LINKS.map(([to, label]) => (
              <Link key={to} to={to} className={itemClass}>{label}</Link>
            ))}
          </div>
        )}
      </div>

      <NotificationsMenu />

      <div className="relative">
        <button aria-label="Profile menu" onClick={() => toggle("profile")} className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary">
            {userInitials(name)}
          </div>
          <span data-testid="header-user-name" className="hidden text-sm font-medium text-gray-700 sm:block">{name}</span>
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {openMenu === "profile" && (
          <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-200 bg-white py-2 shadow-lg">
            <Link to={PROFILE_PATHS[user?.role] || "/"} className={itemClass}>My Profile</Link>
            <Link to="/settings" className={itemClass}>Settings</Link>
            <div className="my-1 border-t border-gray-100" />
            <LogoutLink className="block w-full text-left px-4 py-2 text-sm font-medium text-red-600 hover:bg-gray-50" />
          </div>
        )}
      </div>
    </div>
  );
}
