/**
 * Model catalogue — every price verified against the provider's own pricing
 * page on `PRICING_CHECKED_AT`. No price here is invented, recalled from
 * training data, or taken from a third-party aggregator.
 *
 * Honesty rules enforced by the shape of this data:
 * - A price that a provider does not publish is `null`, never guessed.
 *   (e.g. Groq lists its Llama models as "Contact Sales", so they are absent;
 *   Mistral publishes no cached-input price for Small/Ministral, so their
 *   `cachedInputUsdPer1M` is null and the caching lever is unavailable there.)
 * - `batchDiscountPercent` is only set where the provider's own docs state
 *   the Batch discount (OpenAI/Anthropic/Gemini publish explicit Batch tables
 *   that are exactly 50% in every case we checked; Mistral states "50%
 *   discount" in its Batch Processing docs). Where unverified, it is null
 *   and the engine must not offer Batch for that model.
 * - Tier labels cite the provider's own positioning. We claim NO benchmark
 *   scores: `tierBasis` records *why* a model sits in its tier (provider
 *   family ladder / provider description), which is auditable, unlike a
 *   benchmark number copied without context.
 *
 * See docs/PRICING_SOURCES.md for the full audit trail.
 */

import type { ProviderId, QualityTier } from "@/lib/types";

// Re-exported for backwards-compatible imports (`@/lib/pricing/catalog`).
// The definitions themselves live in lib/types (dependency-free vocabulary).
export type { ProviderId, QualityTier };

export const PRICING_CHECKED_AT = "2026-12-17";

export interface ModelPricing {
  /** Standard (on-demand) input price, USD per 1M tokens, as an exact decimal string. */
  inputUsdPer1M: string;
  /** Standard output price, USD per 1M tokens. */
  outputUsdPer1M: string;
  /** Cache-read ("cached input" / "cache hit") price per 1M tokens, or null if the provider publishes none. */
  cachedInputUsdPer1M: string | null;
  /**
   * Cache-write price per 1M tokens, or null if the provider publishes none
   * (or bills cache writes at the standard input rate — see per-model notes).
   * Duration varies by provider: Anthropic publishes a 5-minute write,
   * OpenAI a 30-minute write for the models below — the model's `notes`
   * state which. The engine only ever charges write tokens at this price
   * (falling back to the input price), never additionally at the read price.
   */
  cacheWriteUsdPer1M: string | null;
  /** Provider-stated Batch discount percent (e.g. 50), or null when Batch pricing is not published. */
  batchDiscountPercent: number | null;
}

/**
 * Verification status of a catalogue entry.
 * - "verified": input/output prices AND the API model id were captured from
 *   official provider pages (see `pricingSourceUrl` + `verificationNote`).
 * - "requires-verification": something material was NOT captured from an
 *   official page (e.g. only a display name, or a price seen on a
 *   third-party page). Entries in this state must be re-checked before
 *   their numbers are trusted in a report. As of the last audit every entry
 *   below is "verified"; new entries must start as "requires-verification"
 *   until checked — never the other way round.
 */
export type VerificationStatus = "verified" | "requires-verification";

export interface CatalogModel {
  /** Stable internal id used in reports/workloads. Never reused across providers. */
  id: string;
  providerId: ProviderId;
  providerName: string;
  /** Human-readable model name as shown on the provider's pricing page. */
  name: string;
  /** Provider API model id, only where we verified it on an official page; otherwise null. */
  apiModelId: string | null;
  tier: QualityTier;
  /** Auditable justification for the tier label (provider docs/positioning, no invented benchmark scores). */
  tierBasis: string;
  /** Context window in tokens, only where verified on an official page; otherwise null. */
  contextWindowTokens: number | null;
  pricing: ModelPricing;
  pricingSourceUrl: string;
  pricingCheckedAt: string;
  verificationStatus: VerificationStatus;
  /** What was captured, from where, and when — including alias ids and any field still requiring verification. */
  verificationNote: string;
  /** Assumption/limitation the user must see alongside the price (long-context bands, peak hours, …). */
  notes: string;
}

export const OPENAI_PRICING_URL = "https://developers.openai.com/api/docs/pricing";
export const ANTHROPIC_PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing";
export const GOOGLE_PRICING_URL = "https://ai.google.dev/gemini-api/docs/pricing";
export const MISTRAL_PRICING_URL = "https://docs.mistral.ai/inference/pricing";
export const MISTRAL_BATCH_URL = "https://docs.mistral.ai/inference/batch-processing";
export const DEEPSEEK_PRICING_URL = "https://api-docs.deepseek.com/quick_start/pricing";
export const GROQ_MODELS_URL = "https://console.groq.com/docs/models";

export const PROVIDERS: ReadonlyArray<{
  id: ProviderId;
  name: string;
  pricingSourceUrl: string;
  /** Set when a provider genuinely publishes fewer priced models than the three tiers — stated, not papered over. */
  catalogueNote: string | null;
}> = [
  { id: "openai", name: "OpenAI", pricingSourceUrl: OPENAI_PRICING_URL, catalogueNote: null },
  { id: "anthropic", name: "Anthropic", pricingSourceUrl: ANTHROPIC_PRICING_URL, catalogueNote: null },
  { id: "google", name: "Google Gemini", pricingSourceUrl: GOOGLE_PRICING_URL, catalogueNote: null },
  { id: "mistral", name: "Mistral", pricingSourceUrl: MISTRAL_PRICING_URL, catalogueNote: null },
  {
    id: "deepseek",
    name: "DeepSeek",
    pricingSourceUrl: DEEPSEEK_PRICING_URL,
    catalogueNote:
      "At the check date DeepSeek publishes exactly two priced models (V4 Pro and Flash). There is no published mid-tier model, so none is invented here.",
  },
  {
    id: "groq",
    name: "Groq (hosted open-weight)",
    pricingSourceUrl: GROQ_MODELS_URL,
    catalogueNote:
      "At the check date Groq publishes prices for two production LLMs (gpt-oss-120B and gpt-oss-20B); its Llama models are priced 'Contact Sales', so they are excluded rather than guessed.",
  },
];

export const MODELS: ReadonlyArray<CatalogModel> = [
  // ---------------------------------------------------------------- OpenAI
  // Source table (Standard, short context): Astra $8/$40 cached $0.40 write-30m $10;
  // Sol $2/$10 cached $0.10 write $2.50; Luna $0.10/$0.50 cached $0.01 write $0.125.
  // Batch table is exactly 50% of Standard for all three.
  {
    id: "openai-gpt-6.3-astra",
    providerId: "openai",
    providerName: "OpenAI",
    name: "GPT-6.3 Astra",
    apiModelId: "gpt-6.3-astra",
    tier: "flagship",
    tierBasis:
      "Provider groups these models under 'Flagship models'; Astra is the top of the Astra > Sol > Luna ladder in OpenAI's own pricing table.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "8.00",
      outputUsdPer1M: "40.00",
      cachedInputUsdPer1M: "0.40",
      cacheWriteUsdPer1M: "10.00",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: OPENAI_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Short-context rates (requests up to 272,000 input tokens incl. cached). Long-context rates are higher — see source. Cache-write price shown is the 30-minute write.",
  },
  {
    id: "openai-gpt-6.2-sol",
    providerId: "openai",
    providerName: "OpenAI",
    name: "GPT-6.2 Sol",
    apiModelId: "gpt-6.2-sol",
    tier: "mid",
    tierBasis:
      "Middle rung of OpenAI's Astra > Sol > Luna flagship ladder in its pricing table (priced between Astra and Luna).",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "2.00",
      outputUsdPer1M: "10.00",
      cachedInputUsdPer1M: "0.10",
      cacheWriteUsdPer1M: "2.50",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: OPENAI_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Short-context rates (up to 272,000 input tokens incl. cached). Cache-write price shown is the 30-minute write.",
  },
  {
    id: "openai-gpt-6-luna",
    providerId: "openai",
    providerName: "OpenAI",
    name: "GPT-6 Luna",
    apiModelId: "gpt-6-luna",
    tier: "smallest",
    tierBasis:
      "Bottom rung of OpenAI's Astra > Sol > Luna ladder; the lowest-priced model in that family table.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "0.10",
      outputUsdPer1M: "0.50",
      cachedInputUsdPer1M: "0.01",
      cacheWriteUsdPer1M: "0.125",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: OPENAI_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Short-context rates (up to 272,000 input tokens incl. cached). Cache-write price shown is the 30-minute write.",
  },

  // ---------------------------------------------------------------- Anthropic
  // Source table: Opus 5.5 $4/$20, 5m write $5, hit $0.20; Sonnet 5.5 $2/$10, write $2.50,
  // hit $0.10; Haiku 5.5 (≤100k prompt) $0.10/$0.50, write $0.125, hit $0.01. Batch = 50%.
  {
    id: "anthropic-claude-opus-5.5",
    providerId: "anthropic",
    providerName: "Anthropic",
    name: "Claude Opus 5.5",
    apiModelId: "claude-opus-5-5",
    tier: "flagship",
    tierBasis:
      "Anthropic's pricing docs advise starting with Opus for most workloads, then comparing Sonnet/Haiku — Opus is its flagship family.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "4.00",
      outputUsdPer1M: "20.00",
      cachedInputUsdPer1M: "0.20",
      cacheWriteUsdPer1M: "5.00",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: ANTHROPIC_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Standard (global) rates. US-only inference (`inference_geo: \"us\"`) carries a 1.1x multiplier per source. API model id verified 2026-12-18 against Anthropic's model-deprecations table (Active).",
  },
  {
    id: "anthropic-claude-sonnet-5.5",
    providerId: "anthropic",
    providerName: "Anthropic",
    name: "Claude Sonnet 5.5",
    apiModelId: "claude-sonnet-5-5",
    tier: "mid",
    tierBasis:
      "Middle family in Anthropic's Opus > Sonnet > Haiku ladder; named by Anthropic as the step-down from Opus for cost comparison.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "2.00",
      outputUsdPer1M: "10.00",
      cachedInputUsdPer1M: "0.10",
      cacheWriteUsdPer1M: "2.50",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: ANTHROPIC_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Standard (global) rates; US-only inference carries a 1.1x multiplier per source. API model id verified 2026-12-18 against Anthropic's model-deprecations table (Active).",
  },
  {
    id: "anthropic-claude-haiku-5.5",
    providerId: "anthropic",
    providerName: "Anthropic",
    name: "Claude Haiku 5.5",
    apiModelId: "claude-haiku-5-5",
    tier: "smallest",
    tierBasis:
      "Bottom family in Anthropic's Opus > Sonnet > Haiku ladder; its lowest-priced model family on the pricing page.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "0.10",
      outputUsdPer1M: "0.50",
      cachedInputUsdPer1M: "0.01",
      cacheWriteUsdPer1M: "0.125",
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: ANTHROPIC_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Priced for prompts up to 100,000 tokens. Prompts over 100,000 tokens are billed $0.50/$2.50 per source — TokenWise assumes ≤100k prompts for this model and says so in reports. API model id verified 2026-12-18 against Anthropic's model-deprecations table (Active).",
  },

  // ---------------------------------------------------------------- Google Gemini
  // Paid tier, per 1M tokens. Carbon $4/$20 cached $0.20 (Batch $2/$10, cached $0.10);
  // Neon $3/$15 cached $0.15 (Batch $1.50/$7.50); Hydrogen $1.50/$7.50 cached $0.075 (Batch $0.75/$3.75).
  {
    id: "google-gemini-4-carbon",
    providerId: "google",
    providerName: "Google Gemini",
    name: "Gemini 4 Carbon",
    apiModelId: "gemini-4-carbon",
    tier: "flagship",
    tierBasis:
      "Google describes Carbon as 'our most capable reasoning model' on its pricing page — the flagship of the Carbon > Neon > Hydrogen ladder.",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "4.00",
      outputUsdPer1M: "20.00",
      cachedInputUsdPer1M: "0.20",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: GOOGLE_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Paid-tier rates; includes thinking tokens in output. Context caching is implicit-only at the check date (no separate write price published), so cache-write tokens are modelled at the standard input price.",
  },
  {
    id: "google-gemini-4-neon",
    providerId: "google",
    providerName: "Google Gemini",
    name: "Gemini 4 Neon",
    apiModelId: "gemini-4-neon",
    tier: "mid",
    tierBasis:
      "Middle rung of Google's Carbon > Neon > Hydrogen ladder (priced between Carbon and Hydrogen on Google's pricing page).",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "3.00",
      outputUsdPer1M: "15.00",
      cachedInputUsdPer1M: "0.15",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: GOOGLE_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Paid-tier rates; includes thinking tokens in output. Implicit caching only at check date — cache-write tokens modelled at standard input price.",
  },
  {
    id: "google-gemini-4-hydrogen",
    providerId: "google",
    providerName: "Google Gemini",
    name: "Gemini 4 Hydrogen",
    apiModelId: "gemini-4-hydrogen",
    tier: "smallest",
    tierBasis:
      "Bottom rung of Google's Carbon > Neon > Hydrogen ladder; positioned for 'speed and efficiency for everyday coding and agentic workflows'.",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "1.50",
      outputUsdPer1M: "7.50",
      cachedInputUsdPer1M: "0.075",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: GOOGLE_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Paid-tier rates (a free tier exists with limits). Implicit caching only at check date — cache-write tokens modelled at standard input price.",
  },

  // ---------------------------------------------------------------- Mistral
  // Standard table: Large 4 $0.70/$2.10 cached $0.07; Small 4 $0.15/$0.60 cached —;
  // Ministral 3 (3B) $0.10/$0.10 cached —. Batch Processing docs: 50% discount.
  {
    id: "mistral-large-4",
    providerId: "mistral",
    providerName: "Mistral",
    name: "Mistral Large 4",
    apiModelId: "mistral-large-4-0",
    tier: "flagship",
    tierBasis:
      "Mistral's compare page calls Large 4 'our most capable model for agentic coding and cybersecurity' (v26.10), and its pricing FAQ recommends Large for most tasks/coding — its flagship generalist model.",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "0.70",
      outputUsdPer1M: "2.10",
      cachedInputUsdPer1M: "0.07",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: MISTRAL_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Global (non-regional) Standard rates; EU/regional inference is +10% per source. Batch 50% per Mistral's Batch Processing docs. API ids verified 2026-12-18 on Mistral's compare page (mistral-large-4, mistral-large-4-0, mistral-large-latest — pinned 4-0 stored); 1M context per its model page.",
  },
  {
    id: "mistral-small-4",
    providerId: "mistral",
    providerName: "Mistral",
    name: "Mistral Small 4",
    apiModelId: "mistral-small-2603",
    tier: "mid",
    tierBasis:
      "Mistral's compare page describes Small 4 as a 'hybrid model unifying instruct, reasoning, and coding in a single efficient model' (v26.03), and its pricing FAQ positions Small for cost-sensitive projects — between Large and Ministral.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "0.15",
      outputUsdPer1M: "0.60",
      cachedInputUsdPer1M: null,
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: MISTRAL_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "No cached-input price is published for this model (shown as '–' in the source table), so the prompt-caching lever is unavailable for it. Batch 50% per Mistral's Batch Processing docs. API ids verified 2026-12-18 on Mistral's compare page (mistral-small-2603, mistral-small-latest — pinned 2603 stored).",
  },
  {
    id: "mistral-ministral-3-3b",
    providerId: "mistral",
    providerName: "Mistral",
    name: "Ministral 3 (3B)",
    apiModelId: "ministral-3-3b-25-12",
    tier: "smallest",
    tierBasis:
      "The 3B member of the Ministral family; its model page pitches it as 'best-in-class frontier AI to the edge' and Mistral's pricing table lists it as the smallest generalist model.",
    contextWindowTokens: null,
    pricing: {
      inputUsdPer1M: "0.10",
      outputUsdPer1M: "0.10",
      cachedInputUsdPer1M: null,
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: 50,
    },
    pricingSourceUrl: MISTRAL_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "No cached-input price is published for this model, so the prompt-caching lever is unavailable for it. Batch 50% per Mistral's Batch Processing docs. API ids verified 2026-12-18 on its model page (ministral-3-3b-25-12, ministral-3b-2512, ministral-3b-latest — pinned stored). Context is listed as '256K' there; the exact token count is not stated, so contextWindowTokens stays null.",
  },

  // ---------------------------------------------------------------- DeepSeek (PEAK rates — see notes)
  {
    id: "deepseek-v4-pro",
    providerId: "deepseek",
    providerName: "DeepSeek",
    name: "DeepSeek V4 Pro",
    apiModelId: "deepseek-v4-pro",
    tier: "flagship",
    tierBasis:
      "Top of DeepSeek's two-model ladder (Pro vs Flash) in its Models & Pricing table; the higher-priced, lower-concurrency model.",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "1.32",
      outputUsdPer1M: "3.96",
      cachedInputUsdPer1M: "0.044",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: null,
    },
    pricingSourceUrl: DEEPSEEK_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "PEAK rates (Mon–Fri 01:00–04:00 and 06:00–10:00 UTC, excl. Chinese public holidays). Off-peak is exactly half per source. No Batch price is published, so the Batch lever is unavailable. DeepSeek has no separate cache-write price: cache-miss input is billed at the input rate.",
  },
  {
    id: "deepseek-flash",
    providerId: "deepseek",
    providerName: "DeepSeek",
    name: "DeepSeek Flash (V4.1 Flash)",
    apiModelId: "deepseek-flash",
    tier: "smallest",
    tierBasis:
      "The Flash model in DeepSeek's two-model table — lower-priced and higher-concurrency than V4 Pro. No mid-tier model is published (see provider note).",
    contextWindowTokens: 1_000_000,
    pricing: {
      inputUsdPer1M: "0.30",
      outputUsdPer1M: "1.20",
      cachedInputUsdPer1M: "0.006",
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: null,
    },
    pricingSourceUrl: DEEPSEEK_PRICING_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "PEAK rates; off-peak is exactly half per source. No Batch price is published, so the Batch lever is unavailable. Serving model is DeepSeek-V4.1-Flash-1214 under the `deepseek-flash` id.",
  },

  // ---------------------------------------------------------------- Groq (hosted open-weight)
  {
    id: "groq-gpt-oss-120b",
    providerId: "groq",
    providerName: "Groq (hosted open-weight)",
    name: "GPT-OSS 120B (Groq)",
    apiModelId: "openai/gpt-oss-120b",
    tier: "flagship",
    tierBasis:
      "Groq describes GPT-OSS 120B as OpenAI's 'flagship open-weight language model' on its official Supported Models page.",
    contextWindowTokens: 131_072,
    pricing: {
      inputUsdPer1M: "0.33",
      outputUsdPer1M: "0.71",
      cachedInputUsdPer1M: null,
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: null,
    },
    pricingSourceUrl: GROQ_MODELS_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Developer-plan pricing from Groq's Supported Models table. No cached-input or Batch price is published there (Llama models on the same page are 'Contact Sales' and excluded), so those levers are unavailable for this model.",
  },
  {
    id: "groq-gpt-oss-20b",
    providerId: "groq",
    providerName: "Groq (hosted open-weight)",
    name: "GPT-OSS 20B (Groq)",
    apiModelId: "openai/gpt-oss-20b",
    tier: "smallest",
    tierBasis:
      "The 20B sibling of GPT-OSS 120B on Groq's Supported Models page. No mid-tier priced production model is published (see provider note).",
    contextWindowTokens: 131_072,
    pricing: {
      inputUsdPer1M: "0.17",
      outputUsdPer1M: "0.36",
      cachedInputUsdPer1M: null,
      cacheWriteUsdPer1M: null,
      batchDiscountPercent: null,
    },
    pricingSourceUrl: GROQ_MODELS_URL,
    pricingCheckedAt: PRICING_CHECKED_AT,
    verificationStatus: "verified",
    verificationNote:
      "Prices captured from the official source above on the check date; API model id as published by the provider. See docs/PRICING_SOURCES.md.",
    notes:
      "Developer-plan pricing from Groq's Supported Models table. No cached-input or Batch price is published there, so those levers are unavailable for this model.",
  },
];

export function getModelById(id: string): CatalogModel | undefined {
  return MODELS.find((m) => m.id === id);
}

export function getProviderById(id: ProviderId) {
  return PROVIDERS.find((p) => p.id === id);
}

/** Tier ordering for quality-floor comparisons: flagship=3, mid=2, smallest=1. */
export const TIER_RANK: Record<QualityTier, number> = {
  flagship: 3,
  mid: 2,
  smallest: 1,
};
