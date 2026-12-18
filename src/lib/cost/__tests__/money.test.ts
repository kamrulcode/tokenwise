import { describe, expect, it } from "vitest";
import {
  applyDiscountMicro,
  costMicroForTokens,
  formatUsd,
  parseUsdToMicro,
  savingPercent,
} from "../money";

describe("parseUsdToMicro", () => {
  it("parses whole and fractional prices exactly", () => {
    expect(parseUsdToMicro("8")).toBe(8_000_000n);
    expect(parseUsdToMicro("8.00")).toBe(8_000_000n);
    expect(parseUsdToMicro("0.0375")).toBe(37_500n);
    expect(parseUsdToMicro("0.10")).toBe(100_000n);
  });

  it("rejects malformed or sub-micro prices instead of rounding them", () => {
    expect(() => parseUsdToMicro("-1")).toThrow();
    expect(() => parseUsdToMicro("1.2345678")).toThrow();
    expect(() => parseUsdToMicro("abc")).toThrow();
  });
});

describe("costMicroForTokens", () => {
  it("computes an exact line item", () => {
    // 1,000,000 tokens at $8/1M = $8.00
    expect(costMicroForTokens(1_000_000n, parseUsdToMicro("8.00"))).toBe(8_000_000n);
    // 250,000 tokens at $0.30/1M = $0.075
    expect(costMicroForTokens(250_000n, parseUsdToMicro("0.30"))).toBe(75_000n);
  });

  it("rounds half-up once per line item", () => {
    // 1 token at $0.50/1M = $0.0000005 -> half a micro -> rounds up to 1 micro.
    expect(costMicroForTokens(1n, parseUsdToMicro("0.50"))).toBe(1n);
    // 1 token at $0.49/1M = $0.00000049 -> below half -> 0.
    expect(costMicroForTokens(1n, parseUsdToMicro("0.49"))).toBe(0n);
  });

  it("avoids the classic float trap: 0.1-style prices stay exact over many tokens", () => {
    const perToken = costMicroForTokens(3_000_000n, parseUsdToMicro("0.10"));
    expect(perToken).toBe(300_000n);
  });
});

describe("applyDiscountMicro", () => {
  it("applies 50% batch and 20% commitment discounts exactly", () => {
    expect(applyDiscountMicro(1_000_000n, 50)).toBe(500_000n);
    expect(applyDiscountMicro(1_000_000n, 20)).toBe(800_000n);
  });
});

describe("formatUsd", () => {
  it("formats with separators and requested precision", () => {
    expect(formatUsd(1_234_567_890n)).toBe("$1,234.57");
    expect(formatUsd(75_000n)).toBe("$0.08");
    expect(formatUsd(75_000n, 4)).toBe("$0.0750");
    expect(formatUsd(0n)).toBe("$0.00");
  });
});

describe("savingPercent", () => {
  it("returns 0 for a zero baseline and the right value otherwise", () => {
    expect(savingPercent(0n, 0n)).toBe(0);
    expect(savingPercent(1_000_000n, 800_000n)).toBe(20);
    expect(savingPercent(1_000_000n, 250_000n)).toBe(75);
  });
});
