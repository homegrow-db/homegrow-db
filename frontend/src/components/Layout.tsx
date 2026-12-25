import { Boxes, Network, FlaskConical, BookOpen, Dna, LayoutDashboard, Leaf, LogOut, Menu, Moon, Sprout, Sun, UserRound, X } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { md5 } from "../utils/md5";
import { getAvatarUrl } from "../api/auth";
import { useTheme } from "../hooks/useTheme";
import HelpButton from "./HelpButton";

function UserAvatar({ email, username, avatarPath }: { email: string; username: string; avatarPath: string | null }) {
  const [gravatarOk, setGravatarOk] = useState(true);
  const [localAvatarOk, setLocalAvatarOk] = useState(true);

  if (avatarPath && localAvatarOk) {
    return (
      <img
        src={getAvatarUrl()}
        alt=""
        onError={() => setLocalAvatarOk(false)}
        className="sidebar-user-avatar"
        style={{ objectFit: "cover" }}
      />
    );
  }

  if (gravatarOk) {
    const hash = md5(email.trim().toLowerCase());
    return (
      <img
        src={`https://www.gravatar.com/avatar/${hash}?d=404&s=72`}
        alt=""
        onError={() => setGravatarOk(false)}
        className="sidebar-user-avatar"
        style={{ objectFit: "cover" }}
      />
    );
  }

  return <div className="sidebar-user-avatar">{username.charAt(0).toUpperCase()}</div>;
}

export default function Layout() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { path: "/", label: t("nav.dashboard"), icon: LayoutDashboard },
    { path: "/strains", label: t("nav.strains"), icon: Dna },
    { path: "/seeds", label: t("nav.seeds"), icon: Sprout },
    { path: "/grows", label: t("nav.grows"), icon: Leaf },
    { path: "/collection", label: t("collection.title"), icon: Boxes },
    { path: "/lineage", label: t("graph.title"), icon: Network },
    { path: "/terpenes", label: t("nav.terpenes"), icon: FlaskConical },
    { path: "/library", label: t("nav.sources"), icon: BookOpen },
  ];

  const handleLogout = () => {
    localStorage.removeItem("token");
    setUser(null);
    navigate("/login");
  };

  const isActive = (path: string) => {
    if (location.pathname === "/wizard") return path === "/grows";
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  if (!user) return null;

  return (
    <div className="app-layout">
      <div className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`} onClick={() => setSidebarOpen(false)} />

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header-row">
          <div className="sidebar-brand">
            <h2>
              <span className="brand-icon"><img src="/favicon.svg" alt="" /></span>
              Homegrow DB
            </h2>
          </div>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <Link to="/profile" className="sidebar-user" style={{ textDecoration: "none", color: "inherit" }} onClick={() => setSidebarOpen(false)}>
          <UserAvatar email={user.email} username={user.username} avatarPath={user.avatar_path} />
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">{user.username}</div>
            <div className="sidebar-user-email">{user.email}</div>
          </div>
        </Link>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={isActive(item.path) ? "active" : ""}
              onClick={() => setSidebarOpen(false)}
            >
              <span className="sidebar-nav-icon"><item.icon size={19} aria-hidden="true" /></span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <Link to="/profile" className={isActive("/profile") ? "active" : ""} onClick={() => setSidebarOpen(false)}>
            <span className="sidebar-nav-icon"><UserRound size={19} aria-hidden="true" /></span>
            {t("nav.profile")}
          </Link>
          <button onClick={() => { toggleTheme(); setSidebarOpen(false); }} title={theme === "dark" ? t("nav.light_theme") : t("nav.dark_theme")}>
            <span className="sidebar-nav-icon">{theme === "dark" ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}</span>
            {theme === "dark" ? t("nav.light_theme") : t("nav.dark_theme")}
          </button>
          <button onClick={handleLogout}>
            <span className="sidebar-nav-icon"><LogOut size={19} aria-hidden="true" /></span>
            {t("nav.logout")}
          </button>
        </div>
        <HelpButton />
      </aside>

      <div className="main-content">
        <header className="main-header">
          <button className="hamburger" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu size={23} aria-hidden="true" />
          </button>
          <h1>{navItems.find((i) => isActive(i.path))?.label || t("nav.profile")}</h1>
          <div />
        </header>
        <main className="main-body">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav">
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`bottom-nav-item ${isActive(item.path) ? "active" : ""}`}
          >
            <span className="bottom-nav-icon"><item.icon size={19} aria-hidden="true" /></span>
            <span className="bottom-nav-label">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
