import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import {
  ATTRIBUTION,
  NIGERIA_CENTER,
  NIGERIA_ZOOM,
  TILE_URL,
  currentPosition,
  geocode,
  pinIcon,
  round6,
} from "./mapConfig";

function ClickToPlace({ onPick }) {
  useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, 16, { duration: 0.8 });
  }, [map, target]);
  return null;
}

/**
 * Lets an agent set the exact location: search the address, use their current position,
 * click the map, or drag the pin. Calls onChange([lat, lng]) or onChange(null).
 */
export default function LocationPicker({ value, onChange, address }) {
  const [flyTarget, setFlyTarget] = useState(value);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const place = (point, fly = false) => {
    const rounded = [round6(point[0]), round6(point[1])];
    onChange(rounded);
    if (fly) setFlyTarget(rounded);
  };

  const findAddress = async () => {
    if (!address.trim()) {
      setMessage("Fill in the address, city and state first.");
      return;
    }
    setBusy("address");
    setMessage("");
    try {
      const hit = await geocode(address);
      if (hit) {
        place(hit, true);
        setMessage("Found it. Drag the pin if it isn't exactly right.");
      } else {
        setMessage("Couldn't find that address. Click the map to drop the pin instead.");
      }
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy("");
    }
  };

  const useMine = async () => {
    setBusy("gps");
    setMessage("");
    try {
      place(await currentPosition(), true);
      setMessage("Pinned to where you are now. Only do this if you're at the property.");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="picker">
      <div className="picker__actions">
        <button type="button" className="button-ghost" onClick={findAddress} disabled={!!busy}>
          {busy === "address" ? "Searching…" : "Find address on map"}
        </button>
        <button type="button" className="button-ghost" onClick={useMine} disabled={!!busy}>
          {busy === "gps" ? "Locating…" : "Use my current location"}
        </button>
        {value && (
          <button type="button" className="link-button danger" onClick={() => onChange(null)}>
            Remove pin
          </button>
        )}
      </div>

      <div className="map-shell">
        <MapContainer
          center={value || NIGERIA_CENTER}
          zoom={value ? 16 : NIGERIA_ZOOM}
          scrollWheelZoom={false}
          className="map map--picker"
          aria-label="Choose the property location"
        >
          <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
          <ClickToPlace onPick={(p) => place(p)} />
          <FlyTo target={flyTarget} />
          {value && (
            <Marker
              position={value}
              icon={pinIcon}
              draggable
              eventHandlers={{ dragend: (e) => place([e.target.getLatLng().lat, e.target.getLatLng().lng]) }}
            />
          )}
        </MapContainer>
        {!value && <p className="map-float map-float--hint">Click the map to drop a pin</p>}
      </div>

      <p className="muted small" aria-live="polite">
        {message ||
          (value
            ? `Pinned at ${value[0].toFixed(5)}, ${value[1].toFixed(5)}. Drag to adjust.`
            : "Optional, but listings with a pin appear on the map search.")}
      </p>
    </div>
  );
}
