import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Link } from "react-router-dom";
import { formatPrice } from "../format";
import {
  ATTRIBUTION,
  NIGERIA_CENTER,
  NIGERIA_ZOOM,
  TILE_URL,
  hasCoords,
  priceIcon,
  toLatLng,
  youAreHereIcon,
} from "./mapConfig";

/** Zoom to fit the results whenever they change (unless the user is searching a drawn area). */
function FitToResults({ points, enabled, autoMove }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (!enabled || points.length === 0) return;
    // Mark this move as ours so it doesn't trigger "Search this area".
    autoMove.current = true;
    setTimeout(() => {
      autoMove.current = false;
    }, 1200);
    if (points.length === 1) map.setView(points[0], 14, { animate: true });
    else map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return null;
}

/** Show "Search this area" after the user pans or zooms. */
function AreaWatcher({ onMoved, autoMove }) {
  useMapEvents({
    moveend(e) {
      if (autoMove.current) return; // our own fitBounds, not the user
      onMoved(e.target.getBounds());
    },
  });
  return null;
}

export default function ListingsMap({ listings, activeId, onHover, onSearchArea, you, areaActive }) {
  const pinned = useMemo(() => listings.filter(hasCoords), [listings]);
  const points = useMemo(() => pinned.map(toLatLng), [pinned]);
  const [moved, setMoved] = useState(null);
  const autoMove = useRef(false);

  useEffect(() => setMoved(null), [listings]);

  const searchHere = () => {
    const r = (n) => Math.round(n * 1e4) / 1e4;
    onSearchArea(
      [moved.getSouth(), moved.getWest(), moved.getNorth(), moved.getEast()].map(r).join(","),
    );
    setMoved(null);
  };

  return (
    <div className="map-shell">
      <MapContainer center={NIGERIA_CENTER} zoom={NIGERIA_ZOOM} scrollWheelZoom className="map" aria-label="Map of results">
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
        <FitToResults points={you ? [...points, you] : points} enabled={!areaActive} autoMove={autoMove} />
        <AreaWatcher onMoved={setMoved} autoMove={autoMove} />
        {you && <Marker position={you} icon={youAreHereIcon} title="You are here" />}
        {pinned.map((listing) => (
          <Marker
            key={listing.id}
            position={toLatLng(listing)}
            icon={priceIcon(listing.price, listing.id === activeId)}
            zIndexOffset={listing.id === activeId ? 1000 : 0}
            eventHandlers={{
              mouseover: () => onHover?.(listing.id),
              mouseout: () => onHover?.(null),
            }}
          >
            <Popup>
              <Link to={`/listings/${listing.id}`} className="map-popup">
                {listing.main_photo && <img src={listing.main_photo} alt="" />}
                <strong>{formatPrice(listing.price)}</strong>
                <span>{listing.title}</span>
                <small>
                  {listing.city}, {listing.state}
                </small>
              </Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <AnimatePresence>
        {moved && (
          <motion.button
            type="button"
            className="map-float"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            onClick={searchHere}
          >
            Search this area
          </motion.button>
        )}
      </AnimatePresence>

      {pinned.length < listings.length && (
        <p className="map-note">
          {listings.length - pinned.length} of these {listings.length} listings have no map pin yet.
        </p>
      )}
    </div>
  );
}
