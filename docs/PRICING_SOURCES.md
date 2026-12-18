# Pricing sources & audit trail

Every price in `src/lib/pricing/catalog.ts` was read from the provider's own
pricing page on **2026-12-17** and is stored with its source URL and check
date next to the numbers. Nothing is recalled from memory or copied from a
third-party aggregator. If a provider does not publish a price, TokenWise
stores `null` and the corresponding optimisation lever is reported as
unavailable for that model — it is never estimated.

## Sources by provider

| Provider | Official source | What was taken from it |
|---|---|---|
| OpenAI | https://developers.openai.com/api/docs/pricing | Standard short-context input/output/cached-input and 30m-write prices for GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna; Batch table (exactly 50% of Standard for all three). |
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing | Model pricing table (Opus 5.5, Sonnet 5.5, Haiku 5.5 incl. 5m cache-write and cache-hit prices) and the Batch table (50%). |
| Google Gemini | https://ai.google.dev/gemini-api/docs/pricing | Paid-tier Standard and Batch tables for Gemini 4 Carbon, Neon, Hydrogen, incl. context-caching prices. |
| Mistral | https://docs.mistral.ai/inference/pricing (+ https://docs.mistral.ai/inference/batch-processing) | Standard table for Mistral Large 4, Mistral Small 4, Ministral 3 (3B). Batch Processing docs state a 50% discount. |
| DeepSeek | https://api-docs.deepseek.com/quick_start/pricing | Models & Pricing table: `deepseek-v4-pro` and `deepseek-flash`, PEAK cache-hit / cache-miss / output prices. |
| Groq | https://console.groq.com/docs/models | Supported Models table (production): `openai/gpt-oss-120b` $0.33/$0.71, `openai/gpt-oss-20b` $0.17/$0.36 per 1M tokens. |

Machine-readable copies (if you want to re-verify quickly): OpenAI and Google
publish Markdown versions of their docs by appending `.md` to the page URL;
Anthropic's platform docs page above is the canonical table.

## Assumptions and limitations (stated in every report)

1. **OpenAI short context.** Astra/Sol/Luna have separate long-context rates
   above 272,000 input tokens. TokenWise prices the short-context band and
   says so in the report.
2. **Anthropic Haiku prompt length.** Haiku 5.5 prices shown are for prompts
   ≤ 100,000 tokens; longer prompts cost $0.50/$2.50 per the source.
3. **DeepSeek peak pricing.** Peak rates are used as the baseline (the higher,
   published list). Off-peak is exactly half per DeepSeek's footnote.
4. **Cache-write pricing where unpublished.** For Gemini (implicit caching)
   and DeepSeek (cache-miss billing) no separate write price is published at
   the check date, so cache-write tokens are modelled at the standard input
   price. Where a write price *is* published (OpenAI 30m write, Anthropic 5m
   write) it is used — including when it is *more* expensive than plain input,
   which is why the engine only recommends caching when it actually saves.
5. **Batch availability.** Batch is modelled only where the provider states
   the discount (50% for OpenAI, Anthropic, Google, Mistral — verified above)
   and only for workloads marked async. DeepSeek and Groq publish no Batch
   price on the pages checked, so Batch savings are never assumed for them.
6. **Committed capacity 20%.** This is an explicit modelling assumption of
   TokenWise, **not** a provider-published discount. It is applied last, to
   the already-optimised subtotal, and labelled as an assumption in the UI,
   the API response, and the codebase (`COMMITTED_CAPACITY_ASSUMPTION`).

## Quality tiers — justification without invented benchmarks

Tiers follow each provider's own family ladder and positioning language
(recorded per model in `tierBasis` in the catalogue): OpenAI's
Astra > Sol > Luna flagship ladder; Anthropic's Opus > Sonnet > Haiku ladder
(its docs advise starting with Opus, then comparing Sonnet/Haiku); Google's
own Carbon ("our most capable reasoning model") > Neon > Hydrogen
descriptions; Mistral's FAQ (Large for most tasks/coding, Small for
cost-sensitive projects) and the Ministral 3B edge model; DeepSeek's Pro >
Flash table; Groq's description of GPT-OSS 120B as OpenAI's flagship
open-weight model. TokenWise claims **no benchmark scores** — a tier is a
routing constraint ("never recommend below this family's rung"), not a
quality measurement.

## Honest catalogue gaps

- DeepSeek publishes exactly two priced models at the check date and Groq
  publishes two priced production LLMs (its Llama models are "Contact
  Sales"). No mid-tier model is invented for either provider; the gap is
  documented in `PROVIDERS[].catalogueNote`.
- Mistral publishes no cached-input price for Small 4 / Ministral 3
  (shown as "–"), so prompt-caching savings are unavailable for them.

## Dataset contract (structured 2026-12-18)

The dataset is `src/lib/pricing/catalog.ts` (types: `CatalogModel`,
`ModelPricing`, `VerificationStatus`). Every model entry carries:

| Field | Meaning |
|---|---|
| `providerId` | Group: `openai`, `anthropic`, `google`, `mistral`, `deepseek`, `groq` (see `lib/types`) |
| `id` | Stable internal id used in workloads/reports (never reused) |
| `apiModelId` | Provider API model id — non-null only where captured from an official page |
| `name` | Display name as shown on the provider's pricing page |
| `pricing.inputUsdPer1M` / `outputUsdPer1M` | USD per 1M tokens, exact decimal strings (parsed to BigInt micro-dollars; never floats) |
| `pricing.cachedInputUsdPer1M` | Cache-read price per 1M, or `null` when unpublished |
| `pricing.cacheWriteUsdPer1M` | Cache-write price per 1M, or `null` when unpublished / billed at input rate (duration — 5m Anthropic, 30m OpenAI — stated in `notes`) |
| `pricing.batchDiscountPercent` | Provider-stated Batch discount (50 where documented), else `null` — the engine never assumes it |
| `tier` + `tierBasis` | `flagship` / `mid` / `smallest` with the auditable provider-doc justification; task-type routing semantics in `docs/MODEL_TIERS.md` |
| `contextWindowTokens` | Verified context size, or `null` when the provider states only an inexact figure (e.g. "256K") or none |
| `pricingSourceUrl`, `pricingCheckedAt` | Official pricing URL and the date prices were captured from it |
| `verificationStatus` + `verificationNote` | `"verified"` = prices **and** API id captured from official pages; `"requires-verification"` = something material was not captured and must be checked before the entry is trusted. New entries must start as `"requires-verification"`. Catalogue tests enforce: verified ⇒ non-null `apiModelId`; requires-verification ⇒ note says what is missing. |

`null` always means "the provider does not publish this" — never "zero" and
never a placeholder. The engine treats nulls as *lever unavailable*, with the
reason shown in reports.

2026-12-18 additions (prices unchanged, last captured 2026-12-17): API ids
for Anthropic verified on
https://platform.claude.com/docs/en/about-claude/model-deprecations
(all three Active) and for Mistral on
https://docs.mistral.ai/inference/model-selection plus the Mistral Large 4 /
Ministral 3 (3B) model pages (pinned ids stored, `-latest` aliases noted).
Mistral Large 4 context (1M) verified on its model page. As of this audit
all 16 entries are `"verified"`; the two providers with only two priced
models (DeepSeek, Groq) remain documented gaps, not unverified entries.

## Re-verification checklist (before any release)

- [ ] Re-open each URL above; diff every number in `catalog.ts`.
- [ ] Confirm each `apiModelId` is still listed by the provider (and not retired — cf. Anthropic's deprecations page).
- [ ] Update `PRICING_CHECKED_AT`; re-run `npm run test:run`.
- [ ] Check for new long-context bands, cache-write price changes
      (e.g. Google's announced Jan 2027 caching change), and retired models.
