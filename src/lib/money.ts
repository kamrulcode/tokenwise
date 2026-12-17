/**
 * Decimal-safe money arithmetic.
 *
 * Why BigInt micro-dollars?
 * JavaScript numbers are binary floats: 0.1 + 0.2 !== 0.3. For a cost tool that
 * must show its working, that is unacceptable. Instead every price and every
 * computed cost is carried as an integer number of micro-dollars (1 micro =
 * $0.000001) in a BigInt, so multiplication by token counts is exact integer
 * arithmetic. Rounding happens exactly once per line item (half-up), never
 * silently accumulated through floats.
 *
 * Prices in the catalogue are stored as decimal strings (e.g. "8.00") because
 * a string written by a human reading a pricing page cannot drift through
 * float parsing — we parse it digit-by-digit into integer micro-dollars.
 */

export const MICRO_PER_USD = 1_000_000n;
export const TOKENS_PER_PRICE_UNIT = 1_000_000n;

/** Parse a non-negative USD decimal string like "8", "8.5", "0.0375" into micro-dollars. */
export function parseUsdToMicro(value: string): bigint {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid USD amount: ${JSON.stringify(value)}`);
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > 6) {
    // A 7th decimal would be sub-micro; refuse rather than silently round a *price*.
    throw new Error(`USD amount has more than 6 decimal places: ${JSON.stringify(value)}`);
  }
  const paddedFraction = fraction.padEnd(6, "0");
  return BigInt(whole) * MICRO_PER_USD + BigInt(paddedFraction || "0");
}

/**
 * Exact cost, in micro-dollars, of `tokens` tokens billed at
 * `microPer1MTokens` USD per 1M tokens. Rounds half-up to the nearest micro.
 */
export function costMicroForTokens(tokens: bigint, microPer1MTokens: bigint): bigint {
  if (tokens < 0n || microPer1MTokens < 0n) {
    throw new Error("Token counts and prices must be non-negative");
  }
  const numerator = tokens * microPer1MTokens;
  const quotient = numerator / TOKENS_PER_PRICE_UNIT;
  const remainder = numerator % TOKENS_PER_PRICE_UNIT;
  // Half-up: round up when the remainder is at least half the divisor.
  return remainder * 2n >= TOKENS_PER_PRICE_UNIT ? quotient + 1n : quotient;
}

/** Apply a percentage discount to a micro amount. `discountPercent` is 0..100, may be fractional via basis points. */
export function applyDiscountMicro(amountMicro: bigint, discountPercent: number): bigint {
  if (amountMicro < 0n) throw new Error("Amount must be non-negative");
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error("discountPercent must be between 0 and 100");
  }
  // Basis points avoid floats in the common integer-percent case (e.g. 50, 20).
  const basisPoints = BigInt(Math.round(discountPercent * 100));
  const numerator = amountMicro * (10_000n - basisPoints);
  const quotient = numerator / 10_000n;
  const remainder = numerator % 10_000n;
  return remainder * 2n >= 10_000n ? quotient + 1n : quotient;
}

/** Format micro-dollars as USD with thousands separators. Default 2dp for display; pass higher dp for tiny per-request costs. */
export function formatUsd(micro: bigint, fractionDigits = 2): string {
  const negative = micro < 0n;
  const abs = negative ? -micro : micro;
  const whole = abs / MICRO_PER_USD;
  const fraction = abs % MICRO_PER_USD;
  // Round the fraction to the requested number of digits (half-up).
  let centsText: string;
  if (fractionDigits >= 6) {
    centsText = fraction.toString().padStart(6, "0").slice(0, fractionDigits);
  } else {
    const scaleDown = 10n ** BigInt(6 - fractionDigits);
    let rounded = fraction / scaleDown;
    const rem = fraction % scaleDown;
    if (rem * 2n >= scaleDown) rounded += 1n;
    let wholePart = whole;
    if (rounded >= 10n ** BigInt(fractionDigits)) {
      rounded = 0n;
      wholePart += 1n;
    }
    const wholeText = wholePart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    centsText = fractionDigits === 0 ? "" : `.${rounded.toString().padStart(fractionDigits, "0")}`;
    return `${negative ? "-" : ""}$${wholeText}${centsText}`;
  }
  const wholeText = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}$${wholeText}.${centsText}`;
}

/** Percentage saving of `discounted` vs `baseline`, as a number rounded to 1 decimal place. Returns 0 when baseline is 0. */
export function savingPercent(baselineMicro: bigint, discountedMicro: bigint): number {
  if (baselineMicro === 0n) return 0;
  const saved = baselineMicro - discountedMicro;
  // Work in tenths of a percent with integers, then convert once.
  const tenths = (saved * 1000n) / baselineMicro;
  return Number(tenths) / 10;
}
