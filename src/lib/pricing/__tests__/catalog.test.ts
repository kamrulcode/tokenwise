import { describe, expect, it } from "vitest";
import { MODELS, PRICING_CHECKED_AT, PROVIDERS } from "../catalog";
import { parseUsdToMicro } from "@/lib/cost/money";

describe("catalogue integrity", () => {
  it("covers all six provider groups with at least flagship and smallest tiers", () => {
    for (const provider of PROVIDERS) {
      const models = MODELS.filter((m) => m.providerId === provider.id);
      expect(models.length, provider.name).toBeGreaterThanOrEqual(2);
      expect(models.some((m) => m.tier === "flagship"), provider.name).toBe(true);
      expect(models.some((m) => m.tier === "smallest"), provider.name).toBe(true);
    }
  });

  it("has unique ids and every model carries a source URL and the check date", () => {
    const ids = MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of MODELS) {
      expect(m.pricingSourceUrl, m.id).toMatch(/^https:\/\//);
      expect(m.pricingCheckedAt).toBe(PRICING_CHECKED_AT);
      expect(m.tierBasis.length).toBeGreaterThan(20);
    }
  });

  it("every published price parses as exact micro-dollars", () => {
    for (const m of MODELS) {
      expect(parseUsdToMicro(m.pricing.inputUsdPer1M), m.id).toBeGreaterThan(0n);
      expect(parseUsdToMicro(m.pricing.outputUsdPer1M), m.id).toBeGreaterThan(0n);
      if (m.pricing.cachedInputUsdPer1M) parseUsdToMicro(m.pricing.cachedInputUsdPer1M);
      if (m.pricing.cacheWriteUsdPer1M) parseUsdToMicro(m.pricing.cacheWriteUsdPer1M);
      if (m.pricing.batchDiscountPercent !== null) {
        expect([0, 20, 50]).toContain(m.pricing.batchDiscountPercent);
      }
    }
  });

  it("every entry carries an explicit verification status with a note", () => {
    for (const m of MODELS) {
      expect(["verified", "requires-verification"], m.id).toContain(m.verificationStatus);
      expect(m.verificationNote.length, m.id).toBeGreaterThan(20);
      if (m.verificationStatus === "verified") {
        // "Verified" is a strong claim: it requires a captured API model id.
        expect(m.apiModelId, `${m.id} is marked verified but has no API model id`).not.toBeNull();
      } else {
        // Unverified entries must say what is missing — never silent.
        expect(m.verificationNote, m.id).toMatch(/verif|confirm|missing|not (captured|published)/i);
      }
    }
  });

  it("documents providers that publish fewer than three priced models", () => {
    // Guards the honest-catalogue decision: DeepSeek/Groq publish 2 priced models at check date.
    for (const p of PROVIDERS) {
      const count = MODELS.filter((m) => m.providerId === p.id).length;
      if (count < 3) expect(p.catalogueNote, p.name).not.toBeNull();
    }
  });
});
