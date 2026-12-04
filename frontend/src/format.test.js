import { describe, expect, it } from "vitest";
import { firstMessage } from "./api";
import { formatPrice } from "./format";

describe("formatPrice", () => {
  it("formats dollars without decimals", () => {
    expect(formatPrice("650000.00")).toBe("$650,000");
  });

  it("adds /mo to rents", () => {
    expect(formatPrice("2400", "rent")).toBe("$2,400/mo");
  });

  it("falls back when the price is missing", () => {
    expect(formatPrice(undefined)).toBe("Price on request");
  });
});

describe("firstMessage", () => {
  it("reads DRF detail errors", () => {
    expect(firstMessage({ detail: "Not found." })).toBe("Not found.");
  });

  it("reads the first field error", () => {
    expect(firstMessage({ email: ["Already taken."] })).toBe("email: Already taken.");
  });

  it("drops the label for non-field errors", () => {
    expect(firstMessage({ non_field_errors: ["Bad input."] })).toBe("Bad input.");
  });
});
