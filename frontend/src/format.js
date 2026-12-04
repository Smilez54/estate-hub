const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** $450,000, or $2,400/mo for rentals (US rents are quoted per month). */
export function formatPrice(value, purpose) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "Price on request";
  return dollars.format(number) + (purpose === "rent" ? "/mo" : "");
}

export const PURPOSES = [
  ["", "All"],
  ["sale", "Buy"],
  ["rent", "Rent"],
];

export function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const PROPERTY_TYPES = [
  ["house", "House"],
  ["apartment", "Apartment"],
  ["duplex", "Duplex"],
  ["terrace", "Townhouse"],
  ["land", "Land"],
];

// The 50 states plus DC.
export const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
  "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa",
  "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
  "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
  "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
];

/** Short dollar label for sliders, chips and map pins: $950K, $1.5M. */
export function formatPriceShort(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  if (n >= 1e9) return `$${+(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${n}`;
}
