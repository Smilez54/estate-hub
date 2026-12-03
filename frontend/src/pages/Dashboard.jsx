import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { formatDate } from "../format";
import { useRealtime } from "../realtime";

const STATUSES = ["new", "contacted", "closed"];

export default function Dashboard() {
  const { user } = useAuth();
  const [inquiries, setInquiries] = useState(null);
  const [error, setError] = useState("");

  const [tick, setTick] = useState(0);
  useEffect(() => {
    api
      .inquiries()
      .then((data) => setInquiries(data.results))
      .catch((err) => setError(err.message));
  }, [tick]);

  // Live: new inquiries and status changes appear without a refresh.
  useRealtime(["inquiry.created", "inquiry.updated"], () => setTick((t) => t + 1));

  const changeStatus = async (id, status) => {
    try {
      const updated = await api.updateInquiry(id, status);
      setInquiries((list) => list.map((q) => (q.id === id ? { ...q, ...updated } : q)));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>Welcome, {user.first_name || user.username}</h1>
        {user.is_realtor && (
          <Link className="button" to="/agent/listings/new">
            + Add property
          </Link>
        )}
      </div>
      <h2>{user.is_realtor ? "Inquiries on your listings" : "Your inquiries"}</h2>
      {error && <p className="error">{error}</p>}
      {!inquiries && !error && <p>Loading…</p>}
      {inquiries?.length === 0 && (
        <p className="muted">
          No inquiries yet. <Link to="/">Browse listings</Link>
        </p>
      )}
      {inquiries?.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Listing</th>
              {user.is_realtor && <th>From</th>}
              <th>Message</th>
              <th>Sent</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {inquiries.map((q) => (
              <tr key={q.id}>
                <td>
                  <Link to={`/listings/${q.listing}`}>{q.listing_title}</Link>
                </td>
                {user.is_realtor && <td>{q.user_email}</td>}
                <td>{q.message}</td>
                <td>{formatDate(q.created_at)}</td>
                <td>
                  {user.is_realtor && q.user_email !== user.email ? (
                    <select value={q.status} onChange={(e) => changeStatus(q.id, e.target.value)}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className={`badge badge--${q.status}`}>{q.status}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
