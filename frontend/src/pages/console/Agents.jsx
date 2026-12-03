import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { Stars } from "../../components/Stars";
import { formatDate } from "../../format";
import { useRealtime } from "../../realtime";

function responseLabel(minutes) {
  if (minutes == null) return "–";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} d`;
}

/** Green / amber / red for response rate, so slow agents stand out at a glance. */
const rateTone = (rate) => (rate == null ? "" : rate >= 80 ? "good" : rate >= 50 ? "ok" : "bad");

export default function Agents() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api.admin.agents().then(setRows).catch((err) => setError(err.message));
  }, [tick]);
  useRealtime(["inquiry.created", "message.created", "review.changed", "listing.changed", "application.reviewed"], () => setTick((t) => t + 1));

  return (
    <>
      <header className="console__head">
        <h1>Agents</h1>
        <p className="muted">Who responds, who gets attention, and who buyers rate. Slow responders are where buyers drop off.</p>
      </header>
      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="muted">Loading…</p>}
      {rows?.length === 0 && <div className="empty"><p>No verified agents yet.</p></div>}
      {rows?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Listings</th>
                <th>Views</th>
                <th>Saves</th>
                <th>Inquiries</th>
                <th>Response rate</th>
                <th>Typical reply</th>
                <th>Rating</th>
                <th>Last login</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <motion.tr key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <td>
                    <Link to={`/agents/${r.id}`}>
                      <strong>{r.name}</strong>
                    </Link>
                    {r.is_featured && <span className="pill">Featured</span>}
                    <p className="muted small">@{r.username}</p>
                  </td>
                  <td>
                    {r.listings}
                    {r.drafts > 0 && <span className="muted small"> + {r.drafts} draft{r.drafts === 1 ? "" : "s"}</span>}
                  </td>
                  <td>{r.views.toLocaleString()}</td>
                  <td>{r.saves}</td>
                  <td>
                    {r.inquiries}
                    {r.inquiries > r.answered && <span className="muted small"> ({r.inquiries - r.answered} unanswered)</span>}
                  </td>
                  <td>
                    {r.response_rate == null ? "–" : <span className={`rate rate--${rateTone(r.response_rate)}`}>{r.response_rate}%</span>}
                  </td>
                  <td>{responseLabel(r.median_response_minutes)}</td>
                  <td>
                    {r.rating ? (
                      <span className="nowrap">
                        <Stars value={r.rating} size={13} /> {r.rating} <span className="muted small">({r.reviews})</span>
                      </span>
                    ) : (
                      <span className="muted small">No reviews</span>
                    )}
                  </td>
                  <td>{r.last_login ? formatDate(r.last_login) : "Never"}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
