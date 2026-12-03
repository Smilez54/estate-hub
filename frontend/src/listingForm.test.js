import { describe, expect, it } from "vitest";
import { EMPTY_LISTING, checkImage, toFormData, toFormValues, validateListing } from "./listingForm";

const valid = {
  ...EMPTY_LISTING,
  title: "Duplex",
  address: "1 Road",
  city: "Lekki",
  state: "Lagos",
  price: "50000000",
};

describe("validateListing", () => {
  it("accepts a complete listing", () => {
    expect(validateListing(valid)).toBe("");
  });

  it("requires a title", () => {
    expect(validateListing({ ...valid, title: " " })).toMatch(/title/);
  });

  it("rejects a negative price", () => {
    expect(validateListing({ ...valid, price: "-5" })).toMatch(/price/);
  });
});

describe("checkImage", () => {
  it("rejects non-images", () => {
    const file = new File(["x"], "notes.txt", { type: "text/plain" });
    expect(checkImage(file)).toMatch(/not an image/);
  });

  it("rejects files over the size limit", () => {
    const file = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
    expect(checkImage(file)).toMatch(/larger than/);
  });

  it("accepts a small image", () => {
    const file = new File(["x"], "ok.png", { type: "image/png" });
    expect(checkImage(file)).toBe("");
  });
});

describe("form conversion", () => {
  it("skips an empty sqft and sends the publish flag as text", () => {
    const form = toFormData(valid);
    expect(form.has("sqft")).toBe(false);
    expect(form.get("is_published")).toBe("true");
  });

  it("turns API values into strings for inputs", () => {
    const values = toFormValues({ ...valid, bedrooms: 4, sqft: null, is_published: false });
    expect(values.bedrooms).toBe("4");
    expect(values.sqft).toBe("");
    expect(values.is_published).toBe(false);
  });
});
