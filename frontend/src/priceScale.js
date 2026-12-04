// Prices span cheap flats to luxury homes, so the slider uses a logarithmic scale:
// each step is a similar percentage change instead of a fixed dollar amount.
export const SLIDER_STEPS = 100;

function niceRound(value) {
  if (value <= 0) return 0;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = magnitude / 2; // e.g. rounds 37,412,000 to 35,000,000
  return Math.round(value / step) * step;
}

export function positionToPrice(position, min, max) {
  if (position <= 0) return min;
  if (position >= SLIDER_STEPS) return max;
  const low = Math.max(min, 1);
  const raw = low * (max / low) ** (position / SLIDER_STEPS);
  return Math.min(max, Math.max(min, niceRound(raw)));
}

export function priceToPosition(price, min, max) {
  const low = Math.max(min, 1);
  if (price <= low) return 0;
  if (price >= max) return SLIDER_STEPS;
  return Math.round((Math.log(price / low) / Math.log(max / low)) * SLIDER_STEPS);
}
