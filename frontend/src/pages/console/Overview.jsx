import { animate, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { fadeUp, stagger } from "../../motion";
import { useRealtime } from "../../realtime";

function CountUp({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    const controls = animate(0, value, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (v) => {
        if (node) node.textContent = Math.round(v).toLocaleString();
      },
    });
    return () => controls.stop();
  }, [value]);
  return <span ref={ref}>0</span>;
}

function StatCard({ label, value, hint, to, tone }) {
  const body = (
    <>
      <span className="stat__label">{label}</span>
      <span className="stat__value">
        <CountUp value={value} />
      </span>
      {hint && <span className="stat__hint">{hint}</span>}
    </>
  );
  return (
    <motion.div variants={fadeUp} className={`stat ${tone ? `stat--${tone}` : ""}`} whileHover={{ y: -3 }}>
      {to ? <Link to={to}>{body}</Link> : body}
    </motion.div>
  );
}

function InquiryChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const width = 640;
  const height = 200;
  const gap = 8;
  const barWidth = (width - gap * (days.length - 1)) / days.length;

  return (
    <figure className="chart">
      <figcaption>
        <strong>Inquiries, last 14 days</strong>
        <span className="muted small">{total} total</span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height + 28}`} role="img" aria-label={`Inquiries per day, ${total} in total`}>
        {days.map((d, i) => {
          const h = (d.count / max) * (height - 20);
          const x = i * (barWidth + gap);
          const label = new Date(d.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
          return (
            <g key={d.date}>
              <title>{`${label}: ${d.count}`}</title>
              <rect x={x} y={0} width={barWidth} height={height} rx="6" className="chart__track" />
              <motion.rect
                x={x}
                width={barWidth}
                rx="6"
                className={d.count ? "chart__bar" : "chart__bar chart__bar--zero"}
                initial={{ y: height, height: 0 }}
                animate={{ y: height - Math.max(h, 4), height: Math.max(h, 4) }}
                transition={{ duration: 0.6, delay: i * 0.03, ease: "easeOut" }}
              />
              {d.count > 0 && (
                <text x={x + barWidth / 2} y={height - h - 6} textAnchor="middle" className="chart__value">
                  {d.count}
                </text>
              )}
              {i % 2 === 0 && (
                <text x={x + barWidth / 2} y={height + 20} textAnchor="middle" className="chart__axis">
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  const load = () => api.admin.stats().then(setStats).catch((err) => setError(err.message));
  useEffect(() => {
    load();
  }, []);

  // Live: numbers and the chart update the moment anything happens on the site.
  useRealtime(["stats.changed", "listing.changed", "inquiry.created", "inquiry.updated", "application.submitted", "application.reviewed", "report.created"], () => load());

  if (error) return <p className="error">{error}</p>;
  if (!stats) return <div className="skeleton skeleton--gallery" />;

  return (
    <>
      <header className="console__head">
        <h1>Overview</h1>
        <p className="muted">What's happening on EstateHub right now.</p>
      </header>

      {stats.pending_applications > 0 && (
        <motion.div className="notice notice--warn console__alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <strong>{stats.pending_applications} agent application{stats.pending_applications === 1 ? "" : "s"}</strong>{" "}
          waiting for review. <Link to="/console/approvals">Review now →</Link>
        </motion.div>
      )}

      <motion.div className="stats" variants={stagger(0.07)} initial="initial" animate="animate">
        <StatCard label="Published listings" value={stats.listings.published} hint={`${stats.listings.drafts} drafts`} to="/console/listings" />
        <StatCard label="Verified agents" value={stats.agents} hint={`${stats.pending_applications} pending`} to="/console/approvals" tone={stats.pending_applications ? "warn" : ""} />
        <StatCard label="Users" value={stats.users.total} hint={`+${stats.users.new_this_week} this week`} to="/console/users" />
        <StatCard label="Inquiries" value={stats.inquiries.total} hint={`${stats.inquiries.new} awaiting reply`} />
        <StatCard label="Open reports" value={stats.open_reports} hint="Flagged by visitors" to="/console/reports" tone={stats.open_reports ? "warn" : ""} />
      </motion.div>

      <div className="console__grid">
        <motion.div className="panel" variants={fadeUp} initial="initial" animate="animate">
          <InquiryChart days={stats.inquiries_per_day} />
        </motion.div>
        <motion.div className="panel" variants={fadeUp} initial="initial" animate="animate">
          <h2 className="panel__title">Top cities</h2>
          {stats.top_cities.length === 0 && <p className="muted">No published listings yet.</p>}
          <ul className="bars">
            {stats.top_cities.map((c) => (
              <li key={c.city}>
                <span>{c.city}</span>
                <span className="bars__track">
                  <motion.span
                    className="bars__fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${(c.count / stats.top_cities[0].count) * 100}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                  />
                </span>
                <strong>{c.count}</strong>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </>
  );
}
