import { motion } from "framer-motion";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

/** Heart button. Updates instantly (optimistic) and rolls back if the request fails. */
export default function SaveButton({ listingId, saved = false, onChange, variant = "overlay" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSaved, setIsSaved] = useState(saved);
  const [busy, setBusy] = useState(false);

  const toggle = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (busy) return;
    const next = !isSaved;
    setIsSaved(next);
    setBusy(true);
    try {
      await (next ? api.saveListing(listingId) : api.unsaveListing(listingId));
      onChange?.(next);
    } catch {
      setIsSaved(!next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.button
      type="button"
      className={`save-button save-button--${variant} ${isSaved ? "is-saved" : ""}`}
      onClick={toggle}
      aria-pressed={isSaved}
      aria-label={isSaved ? "Remove from saved homes" : "Save this home"}
      whileTap={{ scale: 0.85 }}
    >
      <motion.svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        aria-hidden="true"
        animate={isSaved ? { scale: [1, 1.3, 1] } : { scale: 1 }}
        transition={{ duration: 0.3 }}
      >
        <path
          d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"
          fill={isSaved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </motion.svg>
      {variant === "inline" && <span>{isSaved ? "Saved" : "Save"}</span>}
    </motion.button>
  );
}
