import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { formatDate, formatPrice } from "../format";
import { useRealtime } from "../realtime";

export default function MyListings() {
  const [listings, setListings] = useState(null);
  const [error, setError] = useState("");

  const [tick, setTick] = useState(0);
  useEffect(() => {
    api
      .myListings({ ordering: "-listed_at" })
      .then((data) => setListings(data.results))
      .catch((err) => setError(err.message));
  }, [tick]);

  // Live: changes made in another tab, on another device or by an admin show up here.
  useRealtime("listing.changed", () => setTick((t) => t + 1));

  const togglePublished = async (listing) => {
    try {
      await api.updateListing(listing.id, { is_published: !listing.is_published });
      setListings((list) =>
        list.map((l) => (l.id === listing.id ? { ...l, is_published: !l.is_published } : l)),
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (listing) => {
    if (!window.confirm(`Delete "${listing.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteListing(listing.id);
      setListings((list) => list.filter((l) => l.id !== listing.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>My listings</h1>
        <Link className="button" to="/agent/listings/new">
          + Add property
        </Link>
      </div>

      {error && <p className="error">{error}</p>}
      {!listings && !error && <p>Loading…</p>}
      {listings?.length === 0 && (
        <div className="empty">
          <p>You haven't added any properties yet.</p>
          <Link className="button" to="/agent/listings/new">
            Add your first property
          </Link>
        </div>
      )}

      {listings?.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Property</th>
              <th>Price</th>
              <th>Views</th>
              <th>Listed</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {listings.map((listing) => (
              <tr key={listing.id}>
                <td>
                  <div className="row-title">
                    {listing.main_photo ? (
                      <img src={listing.main_photo} alt="" className="row-thumb" />
                    ) : (
                      <span className="row-thumb row-thumb--empty" />
                    )}
                    <div>
                      <Link to={`/listings/${listing.id}`}>{listing.title}</Link>
                      <p className="muted small">
                        {listing.city}, {listing.state}
                      </p>
                    </div>
                  </div>
                </td>
                <td>{formatPrice(listing.price, listing.purpose)}</td>
                <td>{(listing.views ?? 0).toLocaleString()}</td>
                <td>{formatDate(listing.listed_at)}</td>
                <td>
                  <button
                    type="button"
                    className={`badge-toggle ${listing.is_published ? "is-live" : ""}`}
                    onClick={() => togglePublished(listing)}
                    title="Click to switch between published and draft"
                  >
                    {listing.is_published ? "Published" : "Draft"}
                  </button>
                </td>
                <td className="actions">
                  <Link to={`/agent/listings/${listing.id}/edit`}>Edit</Link>
                  <button type="button" className="link-button danger" onClick={() => remove(listing)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
