import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { formatDate, formatPrice } from "../../format";
import { useRealtime } from "../../realtime";

const FILTERS = [
  ["", "All"],
  ["true", "Published"],
  ["false", "Drafts"],
];

export default function ConsoleListings() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [published, setPublished] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // Debounce typing so we don't call the API on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    api
      .listings({ search: query, ordering: "-listed_at", page_size: 100 })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [query, tick]);
  useRealtime("listing.changed", () => setTick((t) => t + 1));

  const rows = (data?.results || []).filter((l) => published === "" || String(l.is_published) === published);

  const togglePublished = async (listing) => {
    try {
      await api.updateListing(listing.id, { is_published: !listing.is_published });
      setData((d) => ({
        ...d,
        results: d.results.map((l) => (l.id === listing.id ? { ...l, is_published: !l.is_published } : l)),
      }));
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (listing) => {
    if (!window.confirm(`Delete "${listing.title}" for everyone? This cannot be undone.`)) return;
    try {
      await api.deleteListing(listing.id);
      setData((d) => ({ ...d, count: d.count - 1, results: d.results.filter((l) => l.id !== listing.id) }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <header className="console__head">
        <h1>Listings</h1>
        <p className="muted">Every property on the site, including agents' drafts.</p>
      </header>

      <div className="toolbar">
        <input type="search" placeholder="Search title, address or city…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="segmented">
          {FILTERS.map(([value, label]) => (
            <button key={label} type="button" className={published === value ? "is-active" : ""} onClick={() => setPublished(value)}>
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
                <th>Property</th>
                <th>Agent</th>
                <th>Price</th>
                <th>Listed</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {rows.map((l) => (
                  <motion.tr key={l.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <td>
                      <div className="row-title">
                        {l.main_photo ? <img src={l.main_photo} alt="" className="row-thumb" /> : <span className="row-thumb row-thumb--empty" />}
                        <div>
                          <Link to={`/listings/${l.id}`}>{l.title}</Link>
                          <p className="muted small">{l.city}, {l.state}</p>
                        </div>
                      </div>
                    </td>
                    <td>{l.realtor_name}</td>
                    <td>{formatPrice(l.price)}</td>
                    <td>{formatDate(l.listed_at)}</td>
                    <td>
                      <button type="button" className={`badge-toggle ${l.is_published ? "is-live" : ""}`} onClick={() => togglePublished(l)}>
                        {l.is_published ? "Published" : "Draft"}
                      </button>
                    </td>
                    <td className="actions">
                      <Link to={`/agent/listings/${l.id}/edit`}>Edit</Link>
                      <button type="button" className="link-button danger" onClick={() => remove(l)}>
                        Delete
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {rows.length === 0 && <p className="muted center">No listings match.</p>}
          {data.next && <p className="muted small center">Showing the first {data.results.length} of {data.count}. Refine your search to see more.</p>}
        </div>
      )}
    </>
  );
}
