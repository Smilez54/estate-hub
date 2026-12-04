import { describe, expect, it } from "vitest";
import { passwordStrength } from "./password";

describe("passwordStrength", () => {
  it("is empty for no password", () => {
    expect(passwordStrength("").score).toBe(0);
  });

  it("rates common patterns as weak", () => {
    expect(passwordStrength("password123").label).toBe("Weak");
    expect(passwordStrength("aaaaaaaaaaaa").label).toBe("Weak");
  });

  it("rates long mixed passwords as strong", () => {
    expect(passwordStrength("Austin-Homes-2026").label).toBe("Strong");
  });
});
