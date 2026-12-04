import { motion } from "framer-motion";
import { formatPriceShort } from "../format";
import { SLIDER_STEPS, positionToPrice, priceToPosition } from "../priceScale";

/**
 * Two-handle price slider. `value` is [low, high] in dollars; null means "no limit" on that side.
 * Built from two native range inputs, so it works with keyboard and screen readers.
 */
export default function PriceRange({ min, max, value, onChange }) {
  const [low, high] = value;
  const lowPos = low == null ? 0 : priceToPosition(low, min, max);
  const highPos = high == null ? SLIDER_STEPS : priceToPosition(high, min, max);

  const setLow = (pos) => {
    const next = Math.min(Number(pos), highPos - 1);
    onChange([next <= 0 ? null : positionToPrice(next, min, max), high]);
  };
  const setHigh = (pos) => {
    const next = Math.max(Number(pos), lowPos + 1);
    onChange([low, next >= SLIDER_STEPS ? null : positionToPrice(next, min, max)]);
  };

  const lowLabel = low == null ? formatPriceShort(min) : formatPriceShort(low);
  const highLabel = high == null ? `${formatPriceShort(max)}+` : formatPriceShort(high);

  return (
    <div className="price-range">
      <div className="price-range__labels">
        <span>Price</span>
        <motion.strong key={`${lowLabel}-${highLabel}`} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}>
          {low == null && high == null ? "Any price" : `${lowLabel} – ${highLabel}`}
        </motion.strong>
      </div>
      <div className="price-range__control">
        <span className="price-range__track" />
        <span
          className="price-range__fill"
          style={{ left: `${(lowPos / SLIDER_STEPS) * 100}%`, right: `${100 - (highPos / SLIDER_STEPS) * 100}%` }}
        />
        <input
          type="range"
          min="0"
          max={SLIDER_STEPS}
          value={lowPos}
          onChange={(e) => setLow(e.target.value)}
          aria-label="Minimum price"
          aria-valuetext={lowLabel}
          className={lowPos > SLIDER_STEPS - 10 ? "on-top" : ""}
        />
        <input
          type="range"
          min="0"
          max={SLIDER_STEPS}
          value={highPos}
          onChange={(e) => setHigh(e.target.value)}
          aria-label="Maximum price"
          aria-valuetext={highLabel}
        />
      </div>
    </div>
  );
}
