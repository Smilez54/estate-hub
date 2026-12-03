import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { formatDate } from "../../format";
import { useRealtime } from "../../realtime";

const ROLES = [
  ["", "Everyone"],
  ["seeker", "Seekers"],
  ["agent", "Agents"],
  ["admin", "Admins"],
];

export default function Users() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    api.admin
      .users({ search: query, role })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [query, role, tick]);
  // Live: new sign-ups and newly approved agents appear straight away.
  useRealtime(["stats.changed", "application.reviewed"], () => setTick((t) => t + 1));

  const toggleActive = async (u) => {
    const verb = u.is_active ? "Deactivate" : "Reactivate";
    if (!window.confirm(`${verb} ${u.username}? ${u.is_active ? "They won't be able to log in." : ""}`)) return;
    try {
      const updated = await api.admin.setUserActive(u.id, !u.is_active);
      setData((d) => ({ ...d, results: d.results.map((x) => (x.id === u.id ? { ...x, ...updated } : x)) }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <header className="console__head">
        <h1>Users</h1>
        <p className="muted">{data ? `${data.count} account${data.count === 1 ? "" : "s"}` : "Accounts"} across seekers, agents and admins.</p>
      </header>

      <div className="toolbar">
        <input type="search" placeholder="Search name, username or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="segmented">
          {ROLES.map(([value, label]) => (
            <button key={label} type="button" className={role === value ? "is-active" : ""} onClick={() => setRole(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Listings</th>
                <th>Joined</th>
                <th>Last login</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((u, i) => (
                <motion.tr key={u.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <td>
                    <strong>{[u.first_name, u.last_name].filter(Boolean).join(" ") || u.username}</strong>
                    <p className="muted small">@{u.username} · {u.email}</p>
                  </td>
                  <td><span className={`role role--${u.role}`}>{u.role}</span></td>
                  <td>{u.role === "agent" ? u.listing_count : "–"}</td>
                  <td>{formatDate(u.date_joined)}</td>
                  <td>{u.last_login ? formatDate(u.last_login) : "Never"}</td>
                  <td>
                    {u.id === me.id ? (
                      <span className="muted small">You</span>
                    ) : (
                      <button type="button" className={`badge-toggle ${u.is_active ? "is-live" : ""}`} onClick={() => toggleActive(u)}>
                        {u.is_active ? "Active" : "Deactivated"}
                      </button>
                    )}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {data.results.length === 0 && <p className="muted center">No users match.</p>}
        </div>
      )}
    </>
  );
}
