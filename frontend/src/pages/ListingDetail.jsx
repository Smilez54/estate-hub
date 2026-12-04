import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import {
  AreaIcon,
  BathIcon,
  BedIcon,
  CarIcon,
  GridIcon,
  HomeIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
} from "../components/Icons";
import { Amenities, CostCalculator, ReportButton, ShareButton, SimilarListings } from "../components/ListingExtras";
import PhotoViewer from "../components/PhotoViewer";
import SaveButton from "../components/SaveButton";
import { Stars } from "../components/Stars";
import useTitle from "../useTitle";
import { hasCoords } from "../map/mapConfig";
import { PROPERTY_TYPES, formatDate, formatPrice } from "../format";
import { useRealtime } from "../realtime";

const ListingLocation = lazy(() => import("../map/ListingLocation"));
const TYPE_LABELS = Object.fromEntries(PROPERTY_TYPES);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function initials(name) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/* ---------- Gallery ---------- */

function Gallery({ photos, title, onOpen }) {
  if (photos.length === 0) {
    return (
      <div className="mosaic mosaic--empty">
        <HomeIcon width={40} height={40} />
        <span>Photos coming soon</span>
      </div>
    );
  }

  const shown = photos.slice(0, 5);
  return (
    <div className={`mosaic mosaic--${shown.length}`}>
      {shown.map((src, i) => (
        <button key={`${i}-${src}`} type="button" className="mosaic__tile" onClick={() => onOpen(i)}>
          <img src={src} alt={i === 0 ? title : ""} loading={i === 0 ? "eager" : "lazy"} />
        </button>
      ))}
      {photos.length > 1 && (
        <button type="button" className="mosaic__all" onClick={() => onOpen(0)}>
          <GridIcon width={16} height={16} /> Show all {photos.length} photos
        </button>
      )}
    </div>
  );
}

/* ---------- Agent card ---------- */

function InquiryForm({ listing }) {
  const [message, setMessage] = useState(
    `Hi, I'm interested in "${listing.title}". Is it still available, and when can I view it?`,
  );
  const [phone, setPhone] = useState("");
  const [state, setState] = useState({ sending: false, error: "", sent: false, id: null });

  const submit = async (event) => {
    event.preventDefault();
    setState({ sending: true, error: "", sent: false });
    try {
      const created = await api.sendInquiry({ listing: listing.id, message, phone });
      setState({ sending: false, error: "", sent: true, id: created.id });
    } catch (err) {
      setState({ sending: false, error: err.message, sent: false });
    }
  };

  if (state.sent) {
    return (
      <div className="notice notice--ok">
        <strong>Message sent.</strong> {listing.realtor.name} will reply in your{" "}
        <Link to={state.id ? `/inbox/${state.id}` : "/inbox"}>Messages</Link>, and you'll get a notification.
      </div>
    );
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Message
        <textarea
          required
          rows={4}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <label>
        Phone <span className="muted">(optional)</span>
        <input
          type="tel"
          placeholder="+1 (555) 010-0000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      {state.error && <p className="error">{state.error}</p>}
      <button type="submit" className="button-block" disabled={state.sending}>
        {state.sending ? "Sending…" : "Send message"}
      </button>
      <p className="muted small center">Only this agent sees your details.</p>
    </form>
  );
}

function AgentCard({ listing, user }) {
  const { realtor } = listing;
  return (
    <aside className="agent-card">
      <div className="agent">
        {realtor.photo ? (
          <img className="agent__avatar" src={realtor.photo} alt="" />
        ) : (
          <span className="agent__avatar agent__avatar--initials">{initials(realtor.name)}</span>
        )}
        <div>
          <p className="eyebrow">Listing agent</p>
          <h2>
            <Link to={`/agents/${realtor.id}`}>{realtor.name}</Link>
          </h2>
          <Link to={`/agents/${realtor.id}#reviews`} className="agent__rating">
            <Stars value={realtor.average_rating || 0} size={14} />
            <span className="small">
              {realtor.review_count ? `${realtor.average_rating} (${realtor.review_count})` : "No reviews yet"}
            </span>
          </Link>
        </div>
      </div>

      <div className="agent__actions">
        <a className="button-outline" href={`tel:${realtor.phone}`}>
          <PhoneIcon width={18} height={18} /> Call
        </a>
        <a className="button-outline" href={`mailto:${realtor.email}?subject=${encodeURIComponent(listing.title)}`}>
          <MailIcon width={18} height={18} /> Email
        </a>
      </div>

      <hr />

      {listing.is_owner ? (
        <div className="stack">
          <div className="notice notice--info">
            <strong>This is your listing.</strong> Buyers see a message form here.
          </div>
          <Link className="button button-block" to={`/agent/listings/${listing.id}/edit`}>
            Edit listing
          </Link>
          <Link className="center small" to="/inbox">
            View inquiries
          </Link>
        </div>
      ) : user ? (
        <>
          <p className="sender">
            Sending as <strong>{[user.first_name, user.last_name].filter(Boolean).join(" ") || user.username}</strong>
            <span className="muted"> · {user.email}</span>
          </p>
          <InquiryForm listing={listing} />
        </>
      ) : (
        <div className="stack">
          <p>Log in to message the agent and track their reply.</p>
          <Link className="button button-block" to={`/login?next=/listings/${listing.id}`}>
            Log in to send a message
          </Link>
          <p className="muted small center">
            New here? <Link to="/welcome">Create an account</Link>
          </p>
        </div>
      )}
    </aside>
  );
}

/* ---------- Page ---------- */

function DetailSkeleton() {
  return (
    <div className="detail" aria-busy="true">
      <div className="skeleton skeleton--line" style={{ width: "40%" }} />
      <div className="skeleton skeleton--title" />
      <div className="skeleton skeleton--gallery" />
    </div>
  );
}

export default function ListingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [error, setError] = useState("");
  const [viewerIndex, setViewerIndex] = useState(null);

  const load = (quiet = false) => {
    if (!quiet) setListing(null);
    return api
      .listing(id)
      .then(setListing)
      .catch((err) => setError(err.status === 404 ? "This listing is no longer available." : err.message));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Live: if the agent edits or removes this listing, the page updates in place.
  useRealtime("listing.changed", (d) => {
    if (String(d.id) !== String(id)) return;
    if (d.action === "deleted") setError("This listing was just removed by the agent.");
    else load(true);
  });

  useTitle(
    listing ? `${listing.title} in ${listing.city}, ${listing.state}` : "Property",
    listing ? `${formatPrice(listing.price, listing.purpose)}. ${listing.description}` : undefined,
  );

  if (error) {
    return (
      <div className="empty">
        <p>{error}</p>
        <Link className="button" to="/">
          Browse other properties
        </Link>
      </div>
    );
  }
  if (!listing) return <DetailSkeleton />;

  const photos = [listing.main_photo, ...listing.photos.map((p) => p.image)].filter(Boolean);
  const isLand = listing.property_type === "land";
  const facts = [
    !isLand && { icon: BedIcon, label: plural(listing.bedrooms, "bedroom") },
    !isLand && { icon: BathIcon, label: plural(listing.bathrooms, "bathroom") },
    listing.garage > 0 && { icon: CarIcon, label: plural(listing.garage, "parking space") },
    listing.sqft && { icon: AreaIcon, label: `${listing.sqft.toLocaleString()} sqft` },
    { icon: HomeIcon, label: TYPE_LABELS[listing.property_type] || listing.property_type },
  ].filter(Boolean);

  const details = [
    ["Property type", TYPE_LABELS[listing.property_type]],
    !isLand && ["Bedrooms", listing.bedrooms],
    !isLand && ["Bathrooms", listing.bathrooms],
    ["Parking", listing.garage > 0 ? plural(listing.garage, "space") : "None"],
    listing.sqft && ["Size", `${listing.sqft.toLocaleString()} sqft`],
    ["Listed", formatDate(listing.listed_at)],
    ["Last updated", formatDate(listing.updated_at)],
  ].filter(Boolean);

  return (
    <div className="detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Listings</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/?city=${encodeURIComponent(listing.city)}`}>{listing.city}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{listing.title}</span>
      </nav>

      <header className="detail-header">
        <div>
          <span className={`pill pill--${listing.purpose}`}>{listing.purpose === "rent" ? "For rent" : "For sale"}</span>
          <span className="pill">{TYPE_LABELS[listing.property_type]}</span>
          {!listing.is_published && <span className="pill pill--draft">Draft</span>}
          <h1>{listing.title}</h1>
          <p className="location">
            <PinIcon width={18} height={18} />
            {listing.address}, {listing.city}, {listing.state}
          </p>
        </div>
        <div className="detail-header__price">
          <p className="price-xl">{formatPrice(listing.price, listing.purpose)}</p>
          <p className="muted small">Listed {formatDate(listing.listed_at)}</p>
        </div>
      </header>

      <div className="detail-actions">
        <SaveButton key={`${listing.id}-${listing.is_saved}`} listingId={listing.id} saved={listing.is_saved} variant="inline" />
        <ShareButton title={listing.title} />
        {!listing.is_owner && <ReportButton listingId={listing.id} />}
        {listing.views != null && (
          <span className="muted small detail-actions__views">
            👁 {listing.views.toLocaleString()} view{listing.views === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <Gallery photos={photos} title={listing.title} onOpen={setViewerIndex} />

      <div className="detail-layout">
        <div className="detail-main">
          <ul className="fact-tiles">
            {facts.map(({ icon: Icon, label }) => (
              <li key={label}>
                <Icon />
                <span>{label}</span>
              </li>
            ))}
          </ul>

          <section className="section">
            <h2>About this property</h2>
            <p className="prewrap">{listing.description || "The agent hasn't added a description yet."}</p>
          </section>

          {hasCoords(listing) && (
            <section className="section">
              <h2>Location</h2>
              <p className="muted location-line">
                {listing.address}, {listing.city}, {listing.state}
              </p>
              <Suspense fallback={<div className="map map--detail map--loading">Loading map…</div>}>
                <ListingLocation listing={listing} />
              </Suspense>
            </section>
          )}

          <Amenities items={listing.amenities} />

          <section className="section">
            <h2>Property details</h2>
            <dl className="details-list">
              {details.map(([term, value]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <AgentCard listing={listing} user={user} />
      </div>

      <CostCalculator price={listing.price} purpose={listing.purpose} />

      <SimilarListings listingId={listing.id} />

      {viewerIndex !== null && (
        <PhotoViewer
          photos={photos}
          index={viewerIndex}
          onChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
          title={listing.title}
        />
      )}
    </div>
  );
}
