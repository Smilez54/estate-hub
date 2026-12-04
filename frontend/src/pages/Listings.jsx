import { AnimatePresence, motion } from "framer-motion";
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import Drawer from "../components/Drawer";
import ListingCard from "../components/ListingCard";
import Popover from "../components/Popover";
import PriceRange from "../components/PriceRange";
import { PROPERTY_TYPES, PURPOSES, formatPriceShort } from "../format";
import { currentPosition, roundForUrl } from "../map/mapConfig";
import { fadeUp, stagger } from "../motion";
import { useRealtime } from "../realtime";
import useMediaQuery from "../useMediaQuery";
import useTitle from "../useTitle";

// The map library is only downloaded when someone opens the map view.
const ListingsMap = lazy(() => import("../map/ListingsMap"));

const FILTERS = [
  "purpose", "search", "state", "city", "property_type", "min_price", "max_price", "min_bedrooms", "amenities",
  "near", "radius_km", "bbox", "ordering",
];
const SORTS = [
  ["", "Newest first"],
  ["price", "Price: low to high"],
  ["-price", "Price: high to low"],
  ["-bedrooms", "Most bedrooms"],
];
const RADII = [["", "Any distance"], ["5", "Within 5 km"], ["10", "Within 10 km"], ["25", "Within 25 km"], ["50", "Within 50 km"]];
const TYPE_LABELS = Object.fromEntries(PROPERTY_TYPES);
const EMPTY = Object.fromEntries(FILTERS.map((k) => [k, ""]));

const readForm = (params) => Object.fromEntries(FILTERS.map((key) => [key, params.get(key) || ""]));
const withoutPage = (qs) => {
  const p = new URLSearchParams(qs);
  p.delete("page");
  return p.toString();
};

/* ---------- Small filter controls, shared by the desktop bar and the mobile drawer ---------- */

function Select({ label, value, onChange, children, hideLabel }) {
  return (
    <label className={`field-select ${hideLabel ? "field-select--bare" : ""}`}>
      <span className={hideLabel ? "visually-hidden" : ""}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

function AmenityPicker({ amenities, value, onChange }) {
  const chosen = new Set(value ? value.split(",") : []);
  const toggle = (slug) => {
    chosen.has(slug) ? chosen.delete(slug) : chosen.add(slug);
    onChange([...chosen].join(","));
  };
  return (
    <div className="amenity-picker">
      {amenities.map((a) => (
        <label key={a.slug} className={`amenity-option ${chosen.has(a.slug) ? "is-checked" : ""}`}>
          <input type="checkbox" checked={chosen.has(a.slug)} onChange={() => toggle(a.slug)} />
          {a.name}
        </label>
      ))}
    </div>
  );
}

function PurposeTabs({ value, onChange }) {
  return (
    <div className="tabs purpose-tabs" role="tablist" aria-label="Buy or rent">
      {PURPOSES.map(([key, label]) => (
        <button key={label} type="button" role="tab" aria-selected={value === key} className={`tab ${value === key ? "is-active" : ""}`} onClick={() => onChange(key)}>
          {value === key && <motion.span layoutId="purpose-pill" className="tab__pill" />}
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function BedsPicker({ value, onChange }) {
  return (
    <div className="beds" role="group" aria-label="Minimum bedrooms">
      {["", "1", "2", "3", "4", "5"].map((n) => (
        <button key={n || "any"} type="button" className={value === n ? "is-active" : ""} aria-pressed={value === n} onClick={() => onChange(n)}>
          {n ? `${n}+` : "Any"}
        </button>
      ))}
    </div>
  );
}

export default function Listings() {
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(() => readForm(params));
  const [facets, setFacets] = useState(null);
  const [amenities, setAmenities] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem("estatehub.view") || "grid";
    } catch {
      return "grid";
    }
  });
  const [activeId, setActiveId] = useState(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const isMobile = useMediaQuery("(max-width: 860px)");
  const page = Number(params.get("page") || 1);
  const queryKey = params.toString();

  // Dropdown options and the price range depend on buy vs rent (rents are much smaller numbers).
  const loadFacets = useCallback(() => {
    api.facets({ purpose: form.purpose }).then(setFacets).catch(() => setFacets({ states: [], price: {} }));
  }, [form.purpose]);
  useEffect(loadFacets, [loadFacets]);
  useEffect(() => {
    api.amenities().then(setAmenities).catch(() => {});
  }, []);
  useTitle(
    form.purpose === "rent" ? "Homes for rent in the US" : form.purpose === "sale" ? "Homes for sale in the US" : "Find homes for sale and rent",
    "Search verified homes, apartments and land for sale and rent across the United States, with maps, price filters and verified agents.",
  );

  // Fetch results whenever the URL changes (filters live in the URL, so searches are shareable).
  useEffect(() => {
    let cancelled = false;
    setError("");
    setLoading(true);
    const query = Object.fromEntries(new URLSearchParams(queryKey));
    if (view === "map") query.page_size = 100; // show every match on the map
    api
      .listings(query)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [queryKey, view, reloadTick]);

  // Live: when an agent publishes, edits or removes a listing, refresh results and dropdowns.
  useRealtime("listing.changed", () => {
    setReloadTick((t) => t + 1);
    loadFacets();
  });

  // Apply filter changes automatically, with a short pause so dragging the slider stays smooth.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = Object.fromEntries(Object.entries(form).filter(([, v]) => v));
      if (new URLSearchParams(next).toString() !== withoutPage(queryKey)) setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const cities = useMemo(() => {
    if (!facets) return [];
    const states = form.state ? facets.states.filter((s) => s.state === form.state) : facets.states;
    return states.flatMap((s) => s.cities.map((c) => ({ ...c, state: s.state })));
  }, [facets, form.state]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const changeState = (state) =>
    setForm((f) => ({
      ...f,
      state,
      bbox: "",
      city: state && !facets?.states.find((s) => s.state === state)?.cities.some((c) => c.city === f.city) ? "" : f.city,
    }));
  const changeCity = (value) => {
    const match = cities.find((c) => c.city === value);
    setForm((f) => ({ ...f, city: value, bbox: "", state: match && !f.state ? match.state : f.state }));
  };
  const reset = () => setForm((f) => ({ ...EMPTY, purpose: f.purpose }));

  const nearMe = async () => {
    setLocating(true);
    setGeoError("");
    try {
      const [lat, lng] = await currentPosition();
      setForm((f) => ({ ...f, near: `${roundForUrl(lat)},${roundForUrl(lng)}`, ordering: "distance_km", bbox: "" }));
    } catch (err) {
      setGeoError(err.message);
    } finally {
      setLocating(false);
    }
  };
  const clearNear = () =>
    setForm((f) => ({ ...f, near: "", radius_km: "", ordering: f.ordering === "distance_km" ? "" : f.ordering }));

  const switchView = (next) => {
    setView(next);
    try {
      localStorage.setItem("estatehub.view", next);
    } catch {
      /* storage unavailable: the choice just isn't remembered */
    }
  };

  const goTo = (next) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set("page", next);
    setParams(nextParams);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const priceMin = Number(facets?.price?.min) || 0;
  const priceMax = Number(facets?.price?.max) || 0;
  const you = form.near ? form.near.split(",").map(Number) : null;
  const sorts = form.near ? [["distance_km", "Nearest first"], ...SORTS] : SORTS;

  const priceLabel =
    form.min_price || form.max_price
      ? `${form.min_price ? formatPriceShort(form.min_price) : "Any"} – ${form.max_price ? formatPriceShort(form.max_price) : "Any"}`
      : "Price";

  // Removable chips for everything that's currently filtering the results.
  const amenityNames = Object.fromEntries(amenities.map((a) => [a.slug, a.name]));
  const chosenAmenities = form.amenities ? form.amenities.split(",") : [];
  const chips = [
    form.search && { key: "search", label: `“${form.search}”`, clear: () => set("search", "") },
    form.state && { key: "state", label: form.state, clear: () => setForm((f) => ({ ...f, state: "", city: "" })) },
    form.city && { key: "city", label: form.city, clear: () => set("city", "") },
    form.property_type && { key: "type", label: TYPE_LABELS[form.property_type], clear: () => set("property_type", "") },
    form.min_bedrooms && { key: "beds", label: `${form.min_bedrooms}+ beds`, clear: () => set("min_bedrooms", "") },
    (form.min_price || form.max_price) && { key: "price", label: priceLabel, clear: () => setForm((f) => ({ ...f, min_price: "", max_price: "" })) },
    ...chosenAmenities.map((slug) => ({
      key: `amenity-${slug}`,
      label: amenityNames[slug] || slug,
      clear: () => set("amenities", chosenAmenities.filter((s) => s !== slug).join(",")),
    })),
    form.near && { key: "near", label: form.radius_km ? `Within ${form.radius_km} km of you` : "Near you", clear: clearNear },
    form.bbox && { key: "bbox", label: "Map area", clear: () => set("bbox", "") },
  ].filter(Boolean);

  const stateSelect = (bare) => (
    <Select label="State" value={form.state} onChange={changeState} hideLabel={bare}>
      <option value="">All states</option>
      {facets?.states.map((s) => (
        <option key={s.state} value={s.state}>
          {s.state} ({s.count})
        </option>
      ))}
    </Select>
  );
  const citySelect = (bare) => (
    <Select label="City / area" value={form.city} onChange={changeCity} hideLabel={bare}>
      <option value="">{form.state ? `All of ${form.state}` : "All cities"}</option>
      {cities.map((c) => (
        <option key={`${c.state}-${c.city}`} value={c.city}>
          {c.city}
          {form.state ? "" : `, ${c.state}`} ({c.count})
        </option>
      ))}
    </Select>
  );
  const typeSelect = (bare) => (
    <Select label="Property type" value={form.property_type} onChange={(v) => set("property_type", v)} hideLabel={bare}>
      <option value="">Any type</option>
      {PROPERTY_TYPES.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </Select>
  );
  const priceControl =
    priceMax > priceMin ? (
      <PriceRange
        min={priceMin}
        max={priceMax}
        value={[form.min_price ? Number(form.min_price) : null, form.max_price ? Number(form.max_price) : null]}
        onChange={([low, high]) => setForm((f) => ({ ...f, min_price: low ? String(low) : "", max_price: high ? String(high) : "" }))}
      />
    ) : (
      <p className="muted small">Not enough listings to set a price range yet.</p>
    );
  const nearButton = (
    <button type="button" className={`filter-button ${form.near ? "is-set" : ""}`} onClick={form.near ? clearNear : nearMe} disabled={locating}>
      {locating ? "Locating…" : form.near ? "📍 Near you ✕" : "📍 Near me"}
    </button>
  );
  const searchBox = (
    <label className="searchbox">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <span className="visually-hidden">Keyword</span>
      <input type="search" placeholder="Search keyword, street or neighborhood" value={form.search} onChange={(e) => set("search", e.target.value)} />
    </label>
  );
  const resultsLabel = data ? `${data.count} ${data.count === 1 ? "property" : "properties"}` : "Searching…";

  return (
    <>
      <motion.section className="search-head" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="search-head__title">
          <div>
            <h1>{form.purpose === "rent" ? "Homes to rent" : form.purpose === "sale" ? "Homes for sale" : "Find your next home"}</h1>
            <p className="muted">Verified agents. Real listings across the United States.</p>
          </div>
          <PurposeTabs value={form.purpose} onChange={(v) => setForm((f) => ({ ...f, purpose: v, min_price: "", max_price: "" }))} />
        </div>

        {isMobile ? (
          <div className="filterbar filterbar--mobile">
            {searchBox}
            <button type="button" className="filter-button filter-button--primary" onClick={() => setDrawerOpen(true)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              Filters
              {chips.length > 0 && <span className="count-badge count-badge--inline">{chips.length}</span>}
            </button>
          </div>
        ) : (
          <div className="filterbar" role="search">
            {searchBox}
            {stateSelect(true)}
            {citySelect(true)}
            {typeSelect(true)}
            <Popover label={priceLabel} active={Boolean(form.min_price || form.max_price)}>
              <div className="popover__body popover__body--wide">{priceControl}</div>
            </Popover>
            <Popover label={form.min_bedrooms ? `${form.min_bedrooms}+ beds` : "Beds"} active={Boolean(form.min_bedrooms)} align="right">
              <div className="popover__body">
                <p className="popover__title">Minimum bedrooms</p>
                <BedsPicker value={form.min_bedrooms} onChange={(v) => set("min_bedrooms", v)} />
              </div>
            </Popover>
            <Popover label={chosenAmenities.length ? `Amenities (${chosenAmenities.length})` : "Amenities"} active={chosenAmenities.length > 0} align="right">
              <div className="popover__body popover__body--wide">
                <p className="popover__title">Must have</p>
                <AmenityPicker amenities={amenities} value={form.amenities} onChange={(v) => set("amenities", v)} />
              </div>
            </Popover>
            {nearButton}
          </div>
        )}

        <AnimatePresence initial={false}>
          {chips.length > 0 && (
            <motion.div className="active-chips" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <AnimatePresence initial={false}>
                {chips.map((chip) => (
                  <motion.button
                    key={chip.key}
                    type="button"
                    layout
                    className="chip chip--removable"
                    onClick={chip.clear}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    aria-label={`Remove filter ${chip.label}`}
                  >
                    {chip.label} <span aria-hidden="true">✕</span>
                  </motion.button>
                ))}
              </AnimatePresence>
              {form.near && !isMobile && (
                <select className="chip-select" value={form.radius_km} onChange={(e) => set("radius_km", e.target.value)} aria-label="Distance">
                  {RADII.map(([value, label]) => (
                    <option key={label} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
              <button type="button" className="link-button" onClick={reset}>
                Clear all
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        {geoError && <p className="error small">{geoError}</p>}
      </motion.section>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters"
        footer={
          <>
            <button type="button" className="button-ghost" onClick={reset} disabled={chips.length === 0}>
              Clear all
            </button>
            <button type="button" className="button-grow" onClick={() => setDrawerOpen(false)}>
              {loading ? "Updating…" : `Show ${resultsLabel}`}
            </button>
          </>
        }
      >
        <div className="drawer-section">{nearButton}</div>
        {form.near && (
          <div className="drawer-section">
            <Select label="Distance" value={form.radius_km} onChange={(v) => set("radius_km", v)}>
              {RADII.map(([value, label]) => (
                <option key={label} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="drawer-section">{stateSelect(false)}</div>
        <div className="drawer-section">{citySelect(false)}</div>
        <div className="drawer-section">{typeSelect(false)}</div>
        <div className="drawer-section">
          <p className="drawer-label">Bedrooms</p>
          <BedsPicker value={form.min_bedrooms} onChange={(v) => set("min_bedrooms", v)} />
        </div>
        <div className="drawer-section">{priceControl}</div>
        <div className="drawer-section">
          <p className="drawer-label">Must have</p>
          <AmenityPicker amenities={amenities} value={form.amenities} onChange={(v) => set("amenities", v)} />
        </div>
        <div className="drawer-section">
          <Select label="Sort by" value={form.ordering} onChange={(v) => set("ordering", v)}>
            {sorts.map(([value, label]) => (
              <option key={label} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
      </Drawer>

      <div className="results-bar">
        <p className="muted" aria-live="polite">
          {resultsLabel}
          {data && " found"}
          {loading && data && <span className="spinner" aria-hidden="true" />}
        </p>
        <div className="results-bar__tools">
          <div className="segmented" role="group" aria-label="View">
            <button type="button" className={view === "grid" ? "is-active" : ""} onClick={() => switchView("grid")}>
              ▦ Grid
            </button>
            <button type="button" className={view === "map" ? "is-active" : ""} onClick={() => switchView("map")}>
              🗺 Map
            </button>
          </div>
          {!isMobile && (
            <Select label="Sort by" value={form.ordering} onChange={(v) => set("ordering", v)} hideLabel>
              {sorts.map(([value, label]) => (
                <option key={label} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {data && (
        <>
          {data.count === 0 && (
            <div className="empty">
              <p>No properties match those filters yet.</p>
              <button type="button" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}
          <div className={view === "map" ? "split" : ""}>
            <motion.div key={`${withoutPage(queryKey)}-${view}`} className={view === "map" ? "grid grid--split" : "grid"} variants={stagger(0.05)} initial="initial" animate="animate">
              <AnimatePresence initial={false}>
                {data.results.map((listing) => (
                  <motion.div
                    key={listing.id}
                    layout
                    variants={fadeUp}
                    exit={{ opacity: 0, scale: 0.95 }}
                    whileHover={{ y: -4 }}
                    className={`grid__item ${activeId === listing.id ? "is-hovered" : ""}`}
                    onMouseEnter={() => setActiveId(listing.id)}
                    onMouseLeave={() => setActiveId(null)}
                  >
                    <ListingCard listing={listing} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
            <AnimatePresence>
              {view === "map" && (
                <motion.div className="split__map" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <Suspense fallback={<div className="map map--loading">Loading map…</div>}>
                    <ListingsMap
                      listings={data.results}
                      activeId={activeId}
                      onHover={setActiveId}
                      you={you}
                      areaActive={Boolean(form.bbox)}
                      onSearchArea={(bbox) => setForm((f) => ({ ...f, bbox, state: "", city: "" }))}
                    />
                  </Suspense>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {view === "grid" && (data.next || data.previous) && (
            <div className="pager">
              <button type="button" disabled={!data.previous} onClick={() => goTo(page - 1)}>
                Previous
              </button>
              <span>Page {page}</span>
              <button type="button" disabled={!data.next} onClick={() => goTo(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
