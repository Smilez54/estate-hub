import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { initials } from "../components/AgentCard";
import { formatDate, formatPrice } from "../format";
import { checkImage } from "../listingForm";
import { useRealtime } from "../realtime";

/**
 * The agent's public profile: picture and short bio. Shown on their
 * profile page, in "Find an agent" and next to their listings.
 */
function ProfilePanel() {
  const [profile, setProfile] = useState(null);
  const [bio, setBio] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });

  const load = (data) => {
    setProfile(data);
    setBio(data.bio || "");
  };
  useEffect(() => {
    api.agentProfile().then(load).catch(() => {});
  }, []);
  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!profile) return null;

  const pick = (event) => {
    const chosen = event.target.files[0];
    event.target.value = "";
    if (!chosen) return;
    const problem = checkImage(chosen);
    if (problem) return setMessage({ text: problem, error: true });
    setMessage({ text: "", error: false });
    setFile(chosen);
  };

  const send = async (body, done) => {
    setBusy(true);
    setMessage({ text: "", error: false });
    try {
      load(await api.updateAgentProfile(body));
      setFile(null);
      setMessage({ text: done, error: false });
    } catch (err) {
      setMessage({ text: err.message, error: true });
    } finally {
      setBusy(false);
    }
  };

  const save = (event) => {
    event.preventDefault();
    const body = new FormData();
    body.append("bio", bio.trim());
    if (file) body.append("photo", file);
    send(body, "Profile saved");
  };

  const photo = preview || profile.photo;
  const changed = Boolean(file) || bio.trim() !== (profile.bio || "");

  return (
    <form className="panel profile-panel" onSubmit={save}>
      <div className="profile-panel__photo">
        {photo ? (
          <img src={photo} alt="Your profile picture" className="profile-panel__avatar" />
        ) : (
          <span className="profile-panel__avatar agent__avatar--initials">{initials(profile.name)}</span>
        )}
        <label className="button-outline profile-panel__upload">
          {profile.photo || file ? "Change picture" : "Add picture"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} hidden />
        </label>
        {profile.photo && !file && (
          <button type="button" className="link-button danger small" disabled={busy} onClick={() => send({ remove_photo: true }, "Picture removed")}>
            Remove
          </button>
        )}
      </div>

      <div className="profile-panel__fields">
        <h2>Your agent profile</h2>
        <label className="field">
          <span>About you</span>
          <textarea rows={3} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Areas you cover, languages, what you specialise in…" />
        </label>
        <div className="profile-panel__actions">
          <button type="submit" disabled={busy || !changed}>
            {busy ? "Saving…" : "Save profile"}
          </button>
          <Link to={`/agents/${profile.id}`}>View public profile</Link>
          {message.text && <span className={message.error ? "error" : "muted small"}>{message.text}</span>}
        </div>
      </div>
    </form>
  );
}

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

      <ProfilePanel />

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
