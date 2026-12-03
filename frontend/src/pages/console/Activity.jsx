import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { useRealtime } from "../../realtime";

const ICONS = {
  "agent.approved": "✅",
  "agent.rejected": "⛔",
  "report.resolved": "🚩",
  "review.hidden": "🙈",
  "review.restored": "👁",
  "user.deactivated": "🔒",
  "user.reactivated": "🔓",
  "listing.edited": "✏️",
  "listing.deleted": "🗑",
};

function when(iso) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function Activity() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api.admin
      .auditLog()
      .then((d) => setItems(d.results))
      .catch((err) => setError(err.message));
  }, [tick]);
  // Live: entries appear as soon as any admin acts.
  useRealtime("audit.created", () => setTick((t) => t + 1));

  return (
    <>
      <header className="console__head">
        <h1>Activity log</h1>
        <p className="muted">Every moderation action, by whom and when. Entries can't be edited or deleted.</p>
      </header>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <div className="empty"><p>No admin actions yet.</p></div>}
      <ol className="activity">
        <AnimatePresence initial={false}>
          {items?.map((e) => (
            <motion.li key={e.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
              <span className="activity__icon" aria-hidden="true">{ICONS[e.action] || "•"}</span>
              <div>
                <p>
                  <strong>@{e.actor}</strong> {e.summary}
                </p>
                <span className="muted small">
                  {when(e.created_at)} · <code>{e.action}</code>
                </span>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </>
  );
}
