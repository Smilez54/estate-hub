import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { formatDate } from "../format";
import { fadeUp, stagger } from "../motion";
import { useRealtime } from "../realtime";
import { StarInput, Stars } from "./Stars";

function ReviewForm({ realtorId, existing, onSaved }) {
  const [rating, setRating] = useState(existing?.rating || 0);
  const [comment, setComment] = useState(existing?.comment || "");
  const [state, setState] = useState({ busy: false, error: "" });

  const submit = async (event) => {
    event.preventDefault();
    if (!rating) return setState({ busy: false, error: "Choose a star rating." });
    setState({ busy: true, error: "" });
    try {
      await api.submitReview(realtorId, { rating, comment });
      setState({ busy: false, error: "" });
      onSaved();
    } catch (err) {
      setState({ busy: false, error: err.status === 429 ? "Too many reviews recently. Try again later." : err.message });
    }
  };

  return (
    <form className="review-form" onSubmit={submit}>
      <h3>{existing ? "Update your review" : "Rate this agent"}</h3>
      <StarInput value={rating} onChange={setRating} />
      <label>
        <span className="visually-hidden">Your review</span>
        <textarea rows={3} maxLength={1500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How was it? Response time, honesty, the inspection…" />
      </label>
      {state.error && <p className="error small">{state.error}</p>}
      <button type="submit" disabled={state.busy}>
        {state.busy ? "Saving…" : existing ? "Update review" : "Post review"}
      </button>
      <p className="muted small">Reviews show your first name and last initial.</p>
    </form>
  );
}

function ReplyBox({ realtorId, review, onSaved }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(review.agent_reply || "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api.replyToReview(realtorId, review.id, text);
      setOpen(false);
      onSaved();
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <button type="button" className="link-button small" onClick={() => setOpen(true)}>
        {review.agent_reply ? "Edit your reply" : "Reply publicly"}
      </button>
    );
  }
  return (
    <div className="reply-box">
      <textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank them, or respond calmly to a concern" />
      <div className="reply-box__actions">
        <button type="button" className="button-ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="button" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Post reply"}
        </button>
      </div>
    </div>
  );
}

/** Rating summary, breakdown bars and reviews for an agent. */
export default function AgentReviews({ agent, onRatingChanged }) {
  const { user } = useAuth();
  const location = useLocation();
  const [data, setData] = useState(null);

  const load = useCallback(() => api.agentReviews(agent.id).then(setData).catch(() => setData({ results: [], breakdown: {} })), [agent.id]);
  useEffect(() => {
    load();
  }, [load]);

  // Live: new reviews and replies appear without a refresh.
  useRealtime("review.changed", (d) => {
    if (String(d.realtor_id) !== String(agent.id)) return;
    load();
    onRatingChanged?.();
  });

  if (!data) return null;
  const total = agent.review_count || 0;
  const saved = () => {
    load();
    onRatingChanged?.();
  };

  return (
    <section className="reviews">
      <h2>Reviews</h2>
      <div className="reviews__summary">
        <div className="reviews__score">
          <strong>{agent.average_rating ?? "–"}</strong>
          <Stars value={agent.average_rating || 0} size={20} />
          <span className="muted small">
            {total} review{total === 1 ? "" : "s"}
          </span>
        </div>
        <ul className="reviews__bars">
          {["5", "4", "3", "2", "1"].map((stars) => {
            const n = data.breakdown?.[stars] || 0;
            return (
              <li key={stars}>
                <span>{stars}★</span>
                <span className="bars__track">
                  <motion.span className="bars__fill bars__fill--gold" initial={{ width: 0 }} animate={{ width: total ? `${(n / total) * 100}%` : 0 }} transition={{ duration: 0.6 }} />
                </span>
                <span className="muted small">{n}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {data.can_review && <ReviewForm key={data.my_review?.id || "new"} realtorId={agent.id} existing={data.my_review} onSaved={saved} />}
      {!user && (
        <p className="muted small">
          <Link to={`/login?next=${encodeURIComponent(location.pathname)}`}>Log in</Link> to review agents you've contacted.
        </p>
      )}
      {user && !data.can_review && !agent.is_me && (
        <p className="muted small">You can review this agent after you message them about one of their listings.</p>
      )}

      {data.results.length === 0 ? (
        <p className="muted">No reviews yet.</p>
      ) : (
        <motion.ul className="review-list" variants={stagger(0.05)} initial="initial" animate="animate">
          <AnimatePresence initial={false}>
            {data.results.map((r) => (
              <motion.li key={r.id} layout variants={fadeUp} className="review">
                <header>
                  <span className="review__avatar">{r.author_name[0]}</span>
                  <div>
                    <strong>{r.author_name}</strong>
                    {r.is_mine && <span className="pill pill--you">You</span>}
                    <div className="review__meta">
                      <Stars value={r.rating} size={14} />
                      <span className="muted small">{formatDate(r.created_at)}</span>
                    </div>
                  </div>
                </header>
                {r.comment && <p className="review__comment">{r.comment}</p>}
                {r.agent_reply && (
                  <div className="review__reply">
                    <strong>Reply from {agent.name.split(" ")[0]}</strong>
                    <p>{r.agent_reply}</p>
                  </div>
                )}
                {agent.is_me && <ReplyBox realtorId={agent.id} review={r} onSaved={load} />}
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </section>
  );
}
