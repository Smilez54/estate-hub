const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

/** ₦45,000,000, or ₦2,500,000/yr for rentals (Nigerian rents are quoted per year). */
export function formatPrice(value, purpose) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "Price on request";
  return naira.format(number) + (purpose === "rent" ? "/yr" : "");
}

export const PURPOSES = [
  ["", "All"],
  ["sale", "Buy"],
  ["rent", "Rent"],
];

export function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const PROPERTY_TYPES = [
  ["house", "House"],
  ["apartment", "Apartment"],
  ["duplex", "Duplex"],
  ["terrace", "Terrace"],
  ["land", "Land"],
];

// Nigeria's 36 states plus the FCT (stored as "Abuja" to match how people search).
export const NIGERIAN_STATES = [
  "Abia", "Abuja", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna",
  "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

/** Short naira label for sliders and chips: ₦9.5M, ₦260M, ₦1.2B. */
export function formatPriceShort(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  if (n >= 1e9) return `₦${+(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `₦${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `₦${Math.round(n / 1e3)}K`;
  return `₦${n}`;
}
