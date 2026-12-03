import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { GridIcon, HomeIcon } from "../../components/Icons";
import { useRealtime } from "../../realtime";

function ShieldIcon(props) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function UsersIcon(props) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
    </svg>
  );
}

const iconProps = {
  width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
};
const ChartIcon = (p) => (
  <svg {...iconProps} {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
const StarIcon = (p) => (
  <svg {...iconProps} {...p}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z" /></svg>
);
const ListIcon = (p) => (
  <svg {...iconProps} {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
);

function FlagIcon(props) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  );
}

export default function ConsoleLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [pending, setPending] = useState(0);
  const [reports, setReports] = useState(0);

  // Keep the approvals badge fresh as the admin moves between sections.
  const refreshCount = () =>
    api.admin
      .stats()
      .then((s) => {
        setPending(s.pending_applications);
        setReports(s.open_reports);
      })
      .catch(() => {});
  useEffect(() => {
    refreshCount();
  }, [location.pathname]);
  useRealtime(["application.submitted", "application.reviewed", "report.created", "stats.changed"], () => refreshCount());

  const links = [
    { to: "/console", label: "Overview", icon: GridIcon, end: true },
    { to: "/console/insights", label: "Insights", icon: ChartIcon },
    { to: "/console/agents", label: "Agents", icon: StarIcon },
    { to: "/console/approvals", label: "Agent approvals", icon: ShieldIcon, badge: pending },
    { to: "/console/listings", label: "Listings", icon: HomeIcon },
    { to: "/console/users", label: "Users", icon: UsersIcon },
    { to: "/console/reports", label: "Reports", icon: FlagIcon, badge: reports },
    { to: "/console/reviews", label: "Reviews", icon: StarIcon },
    { to: "/console/activity", label: "Activity log", icon: ListIcon },
  ];

  return (
    <div className="console">
      <aside className="console__nav">
        <div className="console__who">
          <span className="eyebrow">Admin console</span>
          <strong>{user.first_name || user.username}</strong>
        </div>
        <nav aria-label="Admin sections">
          {links.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} className="console__link">
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="console-active" className="console__active" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                  )}
                  <Icon />
                  <span>{label}</span>
                  {badge > 0 && <span className="count-badge">{badge}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <a className="console__django muted small" href={import.meta.env.VITE_DJANGO_ADMIN_URL || "http://127.0.0.1:8000/admin/"} target="_blank" rel="noreferrer">
          Open Django admin ↗
        </a>
      </aside>

      {/* Enter-only animation per section (see App.jsx for why there's no exit animation). */}
      <motion.section
          key={location.pathname}
          className="console__body"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.3 } }}
        >
          <Outlet context={{ refreshBadge: () => setPending((n) => Math.max(0, n - 1)) }} />
        </motion.section>
    </div>
  );
}
