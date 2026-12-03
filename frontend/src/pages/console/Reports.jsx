import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { formatDate } from "../../format";
import { useRealtime } from "../../realtime";

export default function Reports() {
  const [tab, setTab] = useState("open");
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api.admin
      .reports({ status: tab })
      .then((data) => setItems(data.results))
      .catch((err) => setError(err.message));
  }, [tab, tick]);
  useEffect(() => setItems(null), [tab]);
  useRealtime(["report.created", "stats.changed"], () => setTick((t) => t + 1));

  const resolve = async (report, unpublish) => {
    try {
      await api.admin.resolveReport(report.id, unpublish);
      setItems((list) => list.filter((r) => r.id !== report.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <header className="console__head">
        <h1>Reports</h1>
        <p className="muted">Listings that visitors flagged. Unpublish anything that looks like a scam.</p>
      </header>
      <div className="tabs" role="tablist">
        {[
          ["open", "Open"],
          ["resolved", "Resolved"],
        ].map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className={`tab ${tab === value ? "is-active" : ""}`} onClick={() => setTab(value)}>
            {tab === value && <motion.span layoutId="report-tab" className="tab__pill" />}
            <span>{label}</span>
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <div className="empty"><p>{tab === "open" ? "No open reports. 🎉" : "Nothing resolved yet."}</p></div>}
      <div className="app-list">
        <AnimatePresence>
          {items?.map((r) => (
            <motion.article key={r.id} layout className="app-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 60 }}>
              <header className="app-card__head">
                <div>
                  <h3>
                    <Link to={`/listings/${r.listing_id}`}>{r.listing_title}</Link>
                  </h3>
                  <p className="muted small">
                    Agent: {r.agent} · reported by @{r.reported_by || "deleted user"} · {formatDate(r.created_at)}
                  </p>
                </div>
                <span className={`status status--${r.reason === "scam" ? "rejected" : "pending"}`}>{r.reason_label}</span>
              </header>
              {r.details && <p className="app-card__about">“{r.details}”</p>}
              {!r.listing_published && <p className="muted small">This listing is currently unpublished.</p>}
              {r.status === "open" && (
                <div className="app-card__actions">
                  <button type="button" className="button-ghost" onClick={() => resolve(r, false)}>
                    Dismiss
                  </button>
                  {r.listing_published && (
                    <button type="button" className="button-danger" onClick={() => resolve(r, true)}>
                      Unpublish listing
                    </button>
                  )}
                </div>
              )}
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
