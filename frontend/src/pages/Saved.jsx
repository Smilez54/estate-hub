import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import ListingCard from "../components/ListingCard";
import { fadeUp } from "../motion";
import { useRealtime } from "../realtime";
import useTitle from "../useTitle";

export default function Saved() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useTitle("Saved homes");

  useEffect(() => {
    api
      .savedListings({ page_size: 100 })
      .then((data) => setItems(data.results))
      .catch((err) => setError(err.message));
  }, [tick]);

  // Live: prices and availability of saved homes stay current.
  useRealtime(["listing.changed", "listing.price_dropped"], () => setTick((t) => t + 1));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Saved homes</h1>
          <p className="muted">Tap the heart on any listing to keep it here. We'll tell you if the price drops.</p>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && (
        <div className="empty">
          <p>No saved homes yet.</p>
          <Link className="button" to="/">
            Browse listings
          </Link>
        </div>
      )}
      <div className="grid">
        <AnimatePresence>
          {items?.map((listing) => (
            <motion.div key={listing.id} layout variants={fadeUp} initial="initial" animate="animate" exit={{ opacity: 0, scale: 0.9 }} className="grid__item">
              <ListingCard listing={{ ...listing, is_saved: true }} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
