import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { ATTRIBUTION, TILE_URL, directionsLink, osmLink, pinIcon, toLatLng } from "./mapConfig";

/** Read-only map on the listing page, with links out to OpenStreetMap. */
export default function ListingLocation({ listing }) {
  const position = toLatLng(listing);
  const [lat, lng] = position;
  return (
    <div className="location">
      <MapContainer center={position} zoom={15} scrollWheelZoom={false} className="map map--detail" aria-label="Property location">
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
        <Marker position={position} icon={pinIcon} title={listing.title} />
      </MapContainer>
      <div className="location__links">
        <a href={osmLink(lat, lng)} target="_blank" rel="noreferrer">
          Open larger map ↗
        </a>
        <a href={directionsLink(lat, lng)} target="_blank" rel="noreferrer">
          Get directions ↗
        </a>
      </div>
    </div>
  );
}
