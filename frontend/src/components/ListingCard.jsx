import { Link } from "react-router-dom";
import { formatPrice } from "../format";
import SaveButton from "./SaveButton";

export default function ListingCard({ listing }) {
  return (
    <article className="card card--relative">
      <Link to={`/listings/${listing.id}`} className="card__image">
        <span className={`card__badge card__badge--${listing.purpose || "sale"}`}>
          {listing.purpose === "rent" ? "For rent" : "For sale"}
        </span>
        {listing.main_photo ? (
          <img src={listing.main_photo} alt={listing.title} loading="lazy" />
        ) : (
          <span className="card__placeholder">No photo yet</span>
        )}
      </Link>
      <SaveButton key={`${listing.id}-${listing.is_saved}`} listingId={listing.id} saved={listing.is_saved} />
      <div className="card__body">
        <div className="card__top">
          <p className="card__price">{formatPrice(listing.price, listing.purpose)}</p>
          {listing.distance_km != null && <span className="distance">{listing.distance_km} km away</span>}
        </div>
        <h3>
          <Link to={`/listings/${listing.id}`}>{listing.title}</Link>
        </h3>
        <p className="muted">
          {listing.city}, {listing.state}
        </p>
        <ul className="facts">
          {listing.property_type !== "land" && (
            <>
              <li>{listing.bedrooms} bed</li>
              <li>{listing.bathrooms} bath</li>
            </>
          )}
          {listing.sqft ? <li>{listing.sqft.toLocaleString()} sqft</li> : null}
        </ul>
        <p className="muted small">Agent: {listing.realtor_name}</p>
      </div>
    </article>
  );
}
