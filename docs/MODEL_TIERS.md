# Model tiers — quality tier by task type

TokenWise routes workloads by **tier**: a coarse quality/cost bucket assigned
from each provider's own family ladder and positioning language. A tier is a
*routing constraint* ("never recommend below this rung"), **not a benchmark
score**. TokenWise claims no benchmark results for any model; the per-model
justification (`tierBasis` in `src/lib/pricing/catalog.ts`) quotes or
paraphrases provider documentation so it can be audited.

## Tier definitions (TokenWise routing guidance)

| Tier | Task types it is meant for | Routing meaning |
|---|---|---|
| **Flagship** | Demanding, complex, or high-stakes work where a quality margin matters most: multi-step reasoning, agentic/coding workflows, long-form generation, hardest requests | The ceiling. Always eligible unless the user sets a floor below it. |
| **Mid-tier** | Everyday production work with a quality/cost balance: general chat, summarisation, extraction, standard coding assistance, routine reasoning | Eligible when the workload's floor is "balanced" or "efficient". |
| **Smallest** | High-volume, cost- or latency-sensitive, comparatively routine tasks: classification, short extraction, routing/triage, high-throughput chat and summarisation | Eligible only when the floor is "efficient". Chosen by the engine when it is the cheapest eligible option. |

These task-type descriptions are **TokenWise's routing semantics**, not
provider benchmark claims. Whether a given model is good enough for *your*
task can only be settled by evaluating on your own data — TokenWise's job is
to make the cost consequences of each choice exact and sourced, with the
floor under your control:

- `flagship-required` → only flagship-tier models are ever recommended.
- `balanced` → flagship or mid-tier.
- `efficient` → any tier.

## Per-provider tiers and their justification

Justifications are summarised here; the auditable per-model text lives in
`tierBasis` in the catalogue, and prices in `docs/PRICING_SOURCES.md`.

### OpenAI — Astra > Sol > Luna
Provider groups these under "Flagship models" in its pricing table, as a
price/position ladder: **GPT-6.3 Astra** (flagship) > **GPT-6.2 Sol** (mid) >
**GPT-6 Luna** (smallest).

### Anthropic — Opus > Sonnet > Haiku
Anthropic's pricing docs advise starting with Opus for most workloads, then
comparing Sonnet, then Haiku: **Claude Opus 5.5** (flagship) > **Claude
Sonnet 5.5** (mid) > **Claude Haiku 5.5** (smallest). API ids
(`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`) verified Active
on Anthropic's model-deprecations page, 2026-12-18.

### Google Gemini — Carbon > Neon > Hydrogen
Google's own descriptions: Carbon is "our most capable reasoning model"
(flagship); Neon sits between Carbon and Hydrogen on price (mid); Hydrogen
is positioned for "speed and efficiency for everyday coding and agentic
workflows" (smallest).

### Mistral — Large > Small > Ministral
Mistral's compare page calls **Mistral Large 4** "our most capable model for
agentic coding and cybersecurity" (flagship) and **Mistral Small 4** a
"hybrid model unifying instruct, reasoning, and coding in a single efficient
model" (mid); its pricing FAQ positions Small for cost-sensitive projects.
**Ministral 3 (3B)** (smallest) is the 3B edge model ("best-in-class frontier
AI to the edge" on its model page). API ids verified on Mistral's compare
and model pages, 2026-12-18 (`mistral-large-4-0`, `mistral-small-2603`,
`ministral-3-3b-25-12`; `-latest` aliases also published).

### DeepSeek — Pro > Flash (no mid-tier published)
**DeepSeek V4 Pro** (flagship) > **DeepSeek Flash** (smallest) are the only
two priced models in DeepSeek's Models & Pricing table at the check date.
There is no published mid-tier model, so none is invented.

### Groq (hosted open-weight) — GPT-OSS 120B > GPT-OSS 20B (no mid-tier published)
Groq describes **GPT-OSS 120B** as OpenAI's "flagship open-weight language
model" (flagship) and lists **GPT-OSS 20B** as its smaller production sibling
(smallest). Groq's Llama models are priced "Contact Sales" (excluded, not
guessed) and its remaining priced text model is Preview-only, which Groq
says should not be used in production — excluded for the same reason.

## Rules for changing a tier

1. A tier may only change when the provider's own ladder/positioning changes,
   evidenced on an official page cited in `tierBasis`.
2. Re-verifying prices (see the checklist in `docs/PRICING_SOURCES.md`) must
   re-check tier positioning at the same time.
3. Never import a benchmark score into this dataset without its source,
   date, methodology, and task — an uncontextualised number is worse than none.
