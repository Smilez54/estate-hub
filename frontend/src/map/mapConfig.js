import L from "leaflet";
import { formatPriceShort } from "../format";

// OpenStreetMap tiles: free, no API key. Their usage policy asks for visible attribution.
export const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Contiguous United States.
export const US_CENTER = [39.5, -98.35];
export const US_ZOOM = 4;

/** Coordinates are stored with 6 decimals (about 10 cm), which is what the API accepts. */
export const round6 = (n) => Math.round(n * 1e6) / 1e6;

/** Round a visitor's position before it goes into the URL (3 decimals ≈ 100 m) for privacy. */
export const roundForUrl = (n) => Math.round(n * 1e3) / 1e3;

export const hasCoords = (item) => item.latitude != null && item.longitude != null;
export const toLatLng = (item) => [Number(item.latitude), Number(item.longitude)];

/** Price-tag marker for the search map. */
export function priceIcon(price, active = false) {
  return L.divIcon({
    className: "",
    html: `<span class="price-pin${active ? " is-active" : ""}">${formatPriceShort(price)}</span>`,
    iconSize: null,
    iconAnchor: [30, 34],
  });
}

/** Classic teardrop pin for a single location. */
export const pinIcon = L.divIcon({
  className: "",
  html: '<span class="map-pin"><span class="map-pin__dot"></span></span>',
  iconSize: [36, 46],
  iconAnchor: [18, 44],
});

export const youAreHereIcon = L.divIcon({
  className: "",
  html: '<span class="you-pin"></span>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

export const osmLink = (lat, lng) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
export const directionsLink = (lat, lng) =>
  `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`;

/**
 * Look up an address with OpenStreetMap's free Nominatim service (no key).
 * Their policy allows light use like this: one request when an agent clicks "Find on map".
 */
export async function geocode(address) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({ q: address, format: "json", limit: "1", countrycodes: "us" });
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Address lookup is unavailable right now. Drop the pin by hand.");
  const [hit] = await res.json();
  return hit ? [Number(hit.lat), Number(hit.lon)] : null;
}

/** Ask the browser for the visitor's position. Nothing is sent anywhere except our own search. */
export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser can't share its location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve([pos.coords.latitude, pos.coords.longitude]),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission was denied. You can allow it in your browser settings."
              : "Couldn't get your location. Try again.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}
