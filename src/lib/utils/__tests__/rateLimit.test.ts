import { describe, expect, it } from "vitest";
import { RateLimiter } from "../rateLimit";

describe("RateLimiter", () => {
  it("allows up to the limit, then blocks with a retry-after", () => {
    const limiter = new RateLimiter(3, 60_000);
    const t0 = 1_000_000;
    expect(limiter.check("ip", t0).allowed).toBe(true);
    expect(limiter.check("ip", t0 + 100).allowed).toBe(true);
    expect(limiter.check("ip", t0 + 200).allowed).toBe(true);
    const blocked = limiter.check("ip", t0 + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("windows slide: old requests expire", () => {
    const limiter = new RateLimiter(1, 1_000);
    expect(limiter.check("ip", 0).allowed).toBe(true);
    expect(limiter.check("ip", 500).allowed).toBe(false);
    expect(limiter.check("ip", 1_001).allowed).toBe(true);
  });

  it("keys are independent", () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
    expect(limiter.check("a", 0).allowed).toBe(false);
  });
});
