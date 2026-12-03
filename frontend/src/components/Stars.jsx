import { motion } from "framer-motion";
import { useState } from "react";

const STAR = "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z";

/** Read-only stars. Supports halves, e.g. 4.5. */
export function Stars({ value = 0, size = 16, label }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="stars" role="img" aria-label={label || `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = rounded >= n ? 1 : rounded >= n - 0.5 ? 0.5 : 0;
        const id = `half-${n}-${size}`;
        return (
          <svg key={n} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            {fill === 0.5 && (
              <defs>
                <linearGradient id={id}>
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="50%" stopColor="#e5e7eb" />
                </linearGradient>
              </defs>
            )}
            <path d={STAR} fill={fill === 1 ? "#f59e0b" : fill === 0.5 ? `url(#${id})` : "#e5e7eb"} />
          </svg>
        );
      })}
    </span>
  );
}

/** Clickable stars for writing a review; keyboard users can use the radio buttons. */
export function StarInput({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const words = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
  return (
    <div className="star-input" onMouseLeave={() => setHover(0)}>
      <div role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.label key={n} whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} onMouseEnter={() => setHover(n)}>
            <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="visually-hidden" />
            <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true">
              <path d={STAR} fill={n <= shown ? "#f59e0b" : "#e5e7eb"} />
            </svg>
            <span className="visually-hidden">
              {n} star{n > 1 ? "s" : ""}
            </span>
          </motion.label>
        ))}
      </div>
      <span className="star-input__word">{words[shown]}</span>
    </div>
  );
}
