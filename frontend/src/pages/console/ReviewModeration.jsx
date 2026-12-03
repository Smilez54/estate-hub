import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { Stars } from "../../components/Stars";
import { formatDate } from "../../format";
import { useRealtime } from "../../realtime";

export default function ReviewModeration() {
  const [filter, setFilter] = useState("visible");
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const params = filter === "low" ? { rating: 1, is_hidden: false } : { is_hidden: filter === "hidden" };
    api.admin
      .reviews(params)
      .then((d) => setItems(d.results))
      .catch((err) => setError(err.message));
  }, [filter, tick]);
  useRealtime("review.changed", () => setTick((t) => t + 1));

  const toggle = async (review) => {
    try {
      await api.admin.setReviewHidden(review.id, !review.is_hidden);
      setItems((list) => list.filter((r) => r.id !== review.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <header className="console__head">
        <h1>Reviews</h1>
        <p className="muted">Hide reviews that are abusive, spam or off-topic. Don't hide honest criticism; it's what makes ratings trustworthy.</p>
      </header>
      <div className="segmented">
        {[
          ["visible", "Visible"],
          ["low", "1★ only"],
          ["hidden", "Hidden"],
        ].map(([value, label]) => (
          <button key={value} type="button" className={filter === value ? "is-active" : ""} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <div className="empty"><p>Nothing here.</p></div>}
      <div className="app-list">
        <AnimatePresence>
          {items?.map((r) => (
            <motion.article key={r.id} layout className="app-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 60 }}>
              <header className="app-card__head">
                <div>
                  <h3>
                    <Stars value={r.rating} size={15} /> for <Link to={`/agents/${r.agent_id}`}>{r.agent}</Link>
                  </h3>
                  <p className="muted small">
                    by @{r.author} · {formatDate(r.created_at)}
                  </p>
                </div>
              </header>
              {r.comment ? <p className="app-card__about">“{r.comment}”</p> : <p className="muted small">No comment, rating only.</p>}
              {r.agent_reply && <p className="small"><strong>Agent replied:</strong> {r.agent_reply}</p>}
              <div className="app-card__actions">
                <button type="button" className={r.is_hidden ? "" : "button-danger"} onClick={() => toggle(r)}>
                  {r.is_hidden ? "Restore review" : "Hide review"}
                </button>
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
