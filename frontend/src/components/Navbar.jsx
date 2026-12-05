import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { CloseIcon } from "./Icons";
import Logo from "./Logo";
import { api } from "../api";
import { useRealtime, useRealtimeStatus } from "../realtime";

/** Total unread chat messages for the signed-in user, kept live. */
function useUnreadMessages(user) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    if (!user) return setCount(0);
    api
      .inquiries({ page_size: 100 })
      .then((d) => setCount(d.results.reduce((sum, c) => sum + c.unread_count, 0)))
      .catch(() => {});
  }, [user]);
  useEffect(() => {
    load();
  }, [load]);
  useRealtime(["message.created", "message.read", "inquiry.created"], () => load());
  return count;
}

function LiveDot() {
  const status = useRealtimeStatus();
  const label = { live: "Live updates on", connecting: "Connecting…", offline: "Offline, reconnecting" }[status];
  return (
    <span className={`live-dot live-dot--${status}`} title={label} aria-label={label} role="status" />
  );
}

function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function NavLinks({ user, onLogout, unread }) {
  return (
    <>
      <NavLink to="/" end>
        Listings
      </NavLink>
      <NavLink to="/agents">Agents</NavLink>
      {user ? (
        <>
          <NavLink to="/saved">Saved</NavLink>
          {user.is_staff && <NavLink to="/console">Admin</NavLink>}
          {user.is_realtor ? (
            <NavLink to="/agent/listings">My listings</NavLink>
          ) : user.is_staff ? null : (
            <NavLink to="/onboarding/agent">
              {user.agent_status === "pending" ? "Application status" : "Become an agent"}
            </NavLink>
          )}
          <NavLink to="/inbox" className="nav-messages">
            Messages
            {unread > 0 && <span className="count-badge count-badge--nav">{unread}</span>}
          </NavLink>
          <button type="button" className="link-button" onClick={onLogout}>
            Log out
          </button>
        </>
      ) : (
        <>
          <NavLink to="/login">Log in</NavLink>
          <Link className="button button--sm" to="/welcome">
            Get started
          </Link>
        </>
      )}
    </>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const unread = useUnreadMessages(user);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);

  // While the mobile menu is open: lock page scroll and close on Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <header className={`navbar ${scrolled ? "is-scrolled" : ""}`}>
      <div className="container navbar__inner">
        <Link to="/" aria-label="EstateHub home" className="navbar__brand">
          <Logo size={30} />
          <LiveDot />
        </Link>

        <nav className="navbar__links" aria-label="Main">
          <NavLinks user={user} onLogout={handleLogout} unread={unread} />
        </nav>

        <button
          type="button"
          className="navbar__toggle"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      {/* Rendered into <body>: the navbar's blur effect would otherwise trap the fixed drawer
          inside the 64px header, leaving the links floating over the page. */}
      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                className="drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setOpen(false)}
              />
              <motion.nav
                className="drawer"
                aria-label="Mobile"
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
              >
                <button
                  type="button"
                  className="drawer__close"
                  aria-label="Close menu"
                  onClick={() => setOpen(false)}
                >
                  <CloseIcon />
                </button>
                <NavLinks user={user} onLogout={handleLogout} unread={unread} />
              </motion.nav>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </header>
  );
}
