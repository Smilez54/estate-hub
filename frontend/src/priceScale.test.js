import { describe, expect, it } from "vitest";
import { positionToPrice, priceToPosition } from "./priceScale";

const MIN = 9_500_000;
const MAX = 260_000_000;

describe("price slider scale", () => {
  it("pins the ends to the real min and max", () => {
    expect(positionToPrice(0, MIN, MAX)).toBe(MIN);
    expect(positionToPrice(100, MIN, MAX)).toBe(MAX);
  });

  it("puts the middle of the slider near the geometric mean, not the average", () => {
    const middle = positionToPrice(50, MIN, MAX);
    expect(middle).toBeGreaterThan(40_000_000);
    expect(middle).toBeLessThan(60_000_000);
  });

  it("rounds to friendly numbers", () => {
    expect(positionToPrice(37, MIN, MAX) % 500_000).toBe(0);
  });

  it("converts back to roughly the same position", () => {
    const price = positionToPrice(70, MIN, MAX);
    expect(Math.abs(priceToPosition(price, MIN, MAX) - 70)).toBeLessThanOrEqual(2);
  });
});
