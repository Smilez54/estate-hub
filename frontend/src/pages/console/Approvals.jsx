import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { api } from "../../api";
import { formatDate } from "../../format";
import { useRealtime } from "../../realtime";

const TABS = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
];

function ApplicationCard({ app, onDone }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("Licence number could not be verified. Please check it and re-apply.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      onDone(await fn());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <motion.article
      layout
      className="app-card"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 60, transition: { duration: 0.25 } }}
    >
      <header className="app-card__head">
        <span className="agent__avatar agent__avatar--initials">
          {app.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </span>
        <div>
          <h3>{app.full_name}</h3>
          <p className="muted small">
            @{app.username} · {app.email}
          </p>
        </div>
        <span className={`status status--${app.status}`}>{app.status}</span>
      </header>

      <dl className="app-card__facts">
        <div><dt>Licence no.</dt><dd className="mono">{app.license_number}</dd></div>
        <div><dt>Agency</dt><dd>{app.agency_name || "Independent"}</dd></div>
        <div><dt>City</dt><dd>{app.city}</dd></div>
        <div><dt>Phone</dt><dd>{app.phone}</dd></div>
        <div><dt>Applied</dt><dd>{formatDate(app.created_at)}</dd></div>
      </dl>
      {app.about && <p className="app-card__about">“{app.about}”</p>}
      {app.review_note && <p className="notice notice--warn">Note: {app.review_note}</p>}

      {app.status === "pending" && (
        <AnimatePresence mode="wait" initial={false}>
          {rejecting ? (
            <motion.div key="reject" className="stack" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <label>
                Reason (the applicant sees this)
                <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="app-card__actions">
                <button type="button" className="button-ghost" onClick={() => setRejecting(false)} disabled={busy}>
                  Cancel
                </button>
                <button type="button" className="button-danger" disabled={busy} onClick={() => run(() => api.admin.reject(app.id, note))}>
                  {busy ? "Rejecting…" : "Confirm rejection"}
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="actions" className="app-card__actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <button type="button" className="button-ghost" onClick={() => setRejecting(true)} disabled={busy}>
                Reject
              </button>
              <button type="button" disabled={busy} onClick={() => run(() => api.admin.approve(app.id))}>
                {busy ? "Approving…" : "✓ Approve agent"}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      )}
      {error && <p className="error">{error}</p>}
    </motion.article>
  );
}

export default function Approvals() {
  const { refreshBadge } = useOutletContext();
  const [tab, setTab] = useState("pending");
  const [apps, setApps] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [tick, setTick] = useState(0);
  useEffect(() => {
    api.admin
      .applications({ status: tab })
      .then((data) => setApps(data.results))
      .catch((err) => setError(err.message));
  }, [tab, tick]);
  useEffect(() => setApps(null), [tab]);

  // Live: new applications slide into the queue, and reviews by other admins disappear from it.
  useRealtime(["application.submitted", "application.reviewed"], () => setTick((t) => t + 1));

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const handled = (updated) => {
    setApps((list) => list.filter((a) => a.id !== updated.id));
    refreshBadge();
    setToast(
      updated.status === "approved"
        ? `${updated.full_name} is now a verified agent.`
        : `${updated.full_name}'s application was rejected.`,
    );
  };

  return (
    <>
      <header className="console__head">
        <h1>Agent approvals</h1>
        <p className="muted">Check each licence number before approving. Approved agents can publish listings straight away.</p>
      </header>

      <div className="tabs" role="tablist">
        {TABS.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className={`tab ${tab === value ? "is-active" : ""}`} onClick={() => setTab(value)}>
            {tab === value && <motion.span layoutId="tab-pill" className="tab__pill" />}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!apps && !error && <p className="muted">Loading…</p>}
      {apps?.length === 0 && (
        <motion.div className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <p>{tab === "pending" ? "All caught up. No applications waiting." : `No ${tab} applications.`}</p>
        </motion.div>
      )}

      <div className="app-list">
        <AnimatePresence>
          {apps?.map((app) => (
            <ApplicationCard key={app.id} app={app} onDone={handled} />
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" role="status" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
