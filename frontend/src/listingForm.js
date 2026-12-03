export const MAX_IMAGE_MB = 5;

export const EMPTY_LISTING = {
  title: "",
  purpose: "sale",
  property_type: "house",
  address: "",
  city: "",
  state: "",
  price: "",
  bedrooms: "0",
  bathrooms: "0",
  garage: "0",
  sqft: "",
  description: "",
  latitude: "",
  longitude: "",
  is_published: true,
};

const FIELDS = Object.keys(EMPTY_LISTING);

/** Amenities are a list of slugs, handled separately from the plain fields. */
export function amenitySlugs(listing) {
  return (listing.amenities || []).map((a) => a.slug);
}

/** Turn an API listing into form values (all strings, except the publish flag). */
export function toFormValues(listing) {
  return Object.fromEntries(
    FIELDS.map((key) => {
      const value = listing[key];
      if (key === "is_published") return [key, Boolean(value)];
      return [key, value == null ? "" : String(value)];
    }),
  );
}

/** Return an error message for a field, or "" when the form is valid. */
export function validateListing(values) {
  if (!values.title.trim()) return "Add a title.";
  if (!values.address.trim() || !values.city.trim() || !values.state.trim()) {
    return "Add the full address, city and state.";
  }
  const price = Number(values.price);
  if (!values.price || !Number.isFinite(price) || price < 0) return "Enter a valid price.";
  return "";
}

/** Return an error message if a file is not an acceptable image. */
export function checkImage(file) {
  if (!file.type.startsWith("image/")) return `${file.name} is not an image.`;
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    return `${file.name} is larger than ${MAX_IMAGE_MB} MB.`;
  }
  return "";
}

/** Build the multipart body for create/update. Empty optional numbers are left out. */
export function toFormData(values, mainPhoto, amenities = null) {
  const form = new FormData();
  if (amenities) amenities.forEach((slug) => form.append("amenity_slugs", slug));
  for (const key of FIELDS) {
    const value = values[key];
    if (key === "sqft" && value === "") continue;
    // Empty latitude/longitude are sent as "" which the API stores as "no pin".
    form.append(key, key === "is_published" ? String(Boolean(value)) : value);
  }
  if (mainPhoto) form.append("main_photo", mainPhoto);
  return form;
}
