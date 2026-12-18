/**
 * Shared, dependency-free type vocabulary.
 *
 * Rule for this folder: types only — no runtime code, no imports from other
 * `lib/` folders. That keeps it at the bottom of the dependency graph:
 * pricing, validation, cost and components may all depend on it, and it
 * depends on nothing, so circular imports cannot form through here.
 *
 * Runtime enums that mirror these unions live with their owners
 * (e.g. `providerIdSchema` in lib/validation/schemas.ts) — the Zod schema is
 * the runtime source of truth; these types are its compile-time counterpart.
 */

export type ProviderId = "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq";

export type QualityTier = "flagship" | "mid" | "smallest";
