# TokenWise — LLM Cost Optimizer

TokenWise estimates what a set of LLM workloads costs today at standard
on-demand rates, then shows — with every price linked to the provider's own
pricing page — what you could save via model downgrade/routing, prompt
caching, Batch processing, and committed capacity.

**The AI helps you describe your workloads. It never touches the money.**
All calculations are done by deterministic TypeScript (`src/lib/cost/engine.ts`)
over a verified price catalogue, using integer micro-dollar arithmetic.

## Features

- **6 provider groups, 16 models**: OpenAI, Anthropic, Google Gemini, Mistral,
  DeepSeek, Groq (hosted open-weight) — flagship/mid/smallest tiers where the
  provider publishes them (see Pricing honesty below).
- **Multi-workload input** with per-workload volume, token sizes, latency
  sensitivity and a quality floor; draft autosaves to `localStorage`.
- **Plain-English AI intake** (optional): a structured-JSON extraction step
  validated with Zod. Estimated fields are badged “inferred — please check”,
  unknown fields are listed as missing, and everything stays editable.
  Manual fallback is always available.
- **No double counting**: levers apply as a waterfall (baseline → routing →
  caching → Batch → committed capacity), each measured against the previous
  subtotal. Cache-hit/write/plain tokens partition input exactly.
- **Savings waterfall + charts** (Recharts), per-lever reasons including
  *why a lever was skipped* (e.g. no published Batch price, realtime workload).
- **Committed capacity** modelled as an explicitly labelled **20% assumption**
  applied last — never presented as a provider price.
- **Save & share**: server-recomputed reports persisted in Supabase, public
  `/r/[slug]` URLs with workload names/title redacted and dynamic Open Graph
  images, plus optional email delivery of the report link via Resend.
- **Hard $5/day AI spend cap** in the database (`ai_spend_ledger` with atomic
  reserve/settle), rate limiting on API routes, and graceful degradation:
  with no keys configured the app still runs (manual intake, in-memory reports).

## Pricing honesty

Every price in `src/lib/pricing/catalog.ts` carries its official source URL
and the date it was checked (2026-12-17). Unpublished prices are `null` and
the related lever is reported unavailable — never estimated. Full audit
trail, assumptions (short-context bands, DeepSeek peak rates, …) and quality
tier justifications: [`docs/PRICING_SOURCES.md`](docs/PRICING_SOURCES.md).
Build history is in [`BUILD_LOG.md`](BUILD_LOG.md) — dated by actual work,
not backfilled.

## Quick start (no accounts needed)

```bash
npm install
npm run dev        # http://localhost:3000
```

Without any `.env` values: manual intake works, results calculate locally and
server-side, and saved reports use an in-memory store (links work until the
server restarts — the API says `persisted: false`).

## Enabling production integrations

Copy `.env.example` to `.env.local` and fill in what you have. Setup order:

1. **Supabase** (durable reports/leads/spend ledger): create a project, then
   run `supabase/migrations/0001_init.sql` in the SQL editor. Set
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the
   server-only `SUPABASE_SERVICE_ROLE_KEY`.
2. **Resend** (report emails): verify a sending domain (or use the onboarding
   sender for testing), set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
3. **AI intake**: set `LLM_API_KEY`, `LLM_INTAKE_MODEL` (and optionally
   `LLM_BASE_URL` for any OpenAI-compatible provider). The $5/day cap
   (`LLM_DAILY_SPEND_CAP_USD`, default `5.00`) is enforced in Postgres via
   `reserve_ai_spend`/`settle_ai_spend` — also set a matching spend limit on
   the provider key itself as a second line of defence.
4. Set `NEXT_PUBLIC_APP_URL` to your public origin for absolute share/email links.

## Deploy (Vercel)

1. Push the repo to GitHub and import it in Vercel (framework preset: Next.js).
2. Add the env vars above in Project → Settings → Environment Variables
   (Production + Preview).
3. Deploy. `next build` needs no keys — missing integrations degrade gracefully.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route typegen + `tsc --noEmit` |
| `npm run test:run` | Vitest (money, catalogue, schemas, engine, rate limit, redaction, intake parsing) |

## Architecture

```
src/
  app/                       routes only (thin adapters)
    page.tsx                 landing page (hero, how-it-works, benefits, providers, FAQ)
    calculator/page.tsx      cost analyser (TokenWiseApp) — primary CTA target
    r/[slug]/                public shared report + generateMetadata + OG image
    api/intake/              POST plain-English -> structured workloads (rate-limited, $5/day-capped)
    api/reports/             POST calculate+redact+persist (+lead/email) · GET by slug
  proxy.ts                   Next 16 proxy (at src root): API security headers
  components/
    TokenWiseApp.tsx         page container: state, intake, save/share/email orchestration
    ui/                      shadcn/ui-style primitives (button, card, input, …)
    layout/                  global chrome: Navbar, Footer
    workload/                editable workload form pieces (WorkloadCard)
    dashboard/               read-only results views (ResultsPanel + Recharts)
    landing/                 marketing sections (hero, dashboard preview, benefits, FAQ)
  lib/
    types/                   shared type vocabulary (depends on nothing)
    pricing/                 verified catalogue w/ sources + check date (null = unpublished)
    validation/              Zod contracts for every trust boundary
    cost/                    deterministic waterfall optimiser + BigInt money (no React/next imports)
    ai/                      LLM extraction only; strict JSON + Zod validation
    services/                external services (Resend email)
    supabase/                server (service role) + browser (anon) clients, spend ledger
    utils/                   cn, http, env, rate limiting, redaction
supabase/migrations/0001_init.sql
docs/ARCHITECTURE.md         folder responsibilities + dependency rules
docs/PRICING_SOURCES.md      pricing audit trail + dataset contract
docs/MODEL_TIERS.md          quality tiers by task type + justifications
BUILD_LOG.md
```

Tests live beside the code they cover in `__tests__/` folders inside each
domain (e.g. `src/lib/cost/__tests__/engine.test.ts`).

## Known limitations (stated, not hidden)

- **Rate limiter is per-process memory.** On serverless each instance counts
  separately; the database-backed $5/day ledger is the global hard guard for
  AI spend. For stricter global rate limiting, move counters to Supabase/Redis.
- **In-memory fallbacks** (reports/leads/spend) apply only when Supabase env
  vars are absent, i.e. local dev/CI. API responses flag `persisted: false`.
- **Price bands simplified where documented**: OpenAI short-context rates;
  Anthropic Haiku ≤100k-token prompts; DeepSeek peak rates (off-peak = ½).
  Each assumption is printed in the report and in `docs/PRICING_SOURCES.md`.
- **Intake spend accounting** reserves a conservative per-call estimate
  (`LLM_ESTIMATED_COST_PER_CALL_USD`) against the cap; the provider's actual
  bill may differ slightly. The cap is hard on TokenWise's own accounting.

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui-style
components · Supabase PostgreSQL · Zod · Recharts · Resend · Vitest · Vercel
