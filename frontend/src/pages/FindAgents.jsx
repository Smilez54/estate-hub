import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import AgentCard from "../components/AgentCard";
import { US_STATES } from "../format";
import { fadeUp, stagger } from "../motion";
import { useRealtime } from "../realtime";
import useTitle from "../useTitle";

const SORTS = [
  ["rating", "Top rated"],
  ["reviews", "Most reviewed"],
  ["listings", "Most listings"],
  ["name", "Name A–Z"],
  ["newest", "Newest"],
];
const PURPOSES = [
  ["", "All"],
  ["sale", "Sales"],
  ["rent", "Rentals"],
];
const RATINGS = [
  ["", "Any rating"],
  ["4.5", "4.5★ and up"],
  ["4", "4★ and up"],
  ["3", "3★ and up"],
];

/** Public "Find an agent" directory: search, filter by area and speciality, sort by rating. */
export default function FindAgents() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") || "");
  const [agents, setAgents] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useTitle("Find an agent", "Verified property agents across the US, with ratings and reviews.");

  const area = params.get("area") || "";
  const purpose = params.get("purpose") || "";
  const minRating = params.get("min_rating") || "";
  const ordering = params.get("ordering") || "rating";
  const query = params.get("search") || "";

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  // Debounce typing so the API isn't called on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== query) setParam("search", search.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    setError("");
    api
      .realtors({ search: query, area, purpose, min_rating: minRating, ordering })
      .then(setAgents)
      .catch((err) => setError(err.message));
  }, [query, area, purpose, minRating, ordering, tick]);

  // Ratings and listing counts change live.
  useRealtime(["listing.changed", "review.changed"], () => setTick((t) => t + 1));

  const filtered = Boolean(query || area || purpose || minRating);
  const clear = () => {
    setSearch("");
    setParams({}, { replace: true });
  };

  return (
    <div className="find-agents">
      <header className="page-head page-head--stack">
        <h1>Find an agent</h1>
        <p className="muted">
          Every agent here is verified. Compare ratings, see where they work, then call, email or browse their
          listings.
        </p>
      </header>

      <div className="agent-filters" role="search">
        <input
          type="search"
          placeholder="Search by name, agency or area…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search agents"
        />
        <select value={area} onChange={(e) => setParam("area", e.target.value)} aria-label="State">
          <option value="">All states</option>
          {US_STATES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select value={minRating} onChange={(e) => setParam("min_rating", e.target.value)} aria-label="Minimum rating">
          {RATINGS.map(([value, label]) => (
            <option key={label} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={ordering} onChange={(e) => setParam("ordering", e.target.value === "rating" ? "" : e.target.value)} aria-label="Sort by">
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div className="segmented" role="group" aria-label="Speciality">
          {PURPOSES.map(([value, label]) => (
            <button key={label} type="button" className={purpose === value ? "is-active" : ""} onClick={() => setParam("purpose", value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!agents && !error && <p className="muted">Loading agents…</p>}

      {agents && (
        <p className="muted small">
          {agents.length} agent{agents.length === 1 ? "" : "s"}
          {filtered && (
            <>
              {" "}
              ·{" "}
              <button type="button" className="link-button" onClick={clear}>
                Clear filters
              </button>
            </>
          )}
        </p>
      )}

      {agents?.length === 0 && (
        <div className="empty">
          <p>No agents match these filters.</p>
          <button type="button" onClick={clear}>
            Show all agents
          </button>
        </div>
      )}

      {agents?.length > 0 && (
        <motion.div className="agent-grid" variants={stagger(0.05)} initial="initial" animate="animate" key={`${query}|${area}|${purpose}|${minRating}|${ordering}`}>
          {agents.map((agent) => (
            <motion.div key={agent.id} variants={fadeUp}>
              <AgentCard agent={agent} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}
