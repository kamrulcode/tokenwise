# Build log

Honest, dated log of actual work. Entries are added on the day the work
happens; nobody backdates this file or the git history to simulate a
multi-day schedule.

## 2026-12-17 — Day 1: audit, pricing research, domain core

- Audited the starter repo: fresh `create-next-app` (Next.js 16.5.3, Tailwind
  CSS v4, React 19), no app code, no tests, no git repository.
- Read the installed Next.js 16 docs in `node_modules/next/dist/docs/`
  (route handlers, dynamic routes, metadata/OG images, proxy) before writing
  code — Next 16 differs from older versions (`params` is a Promise,
  middleware is now `proxy.ts`, etc.).
- Verified every model price against the provider's own pricing page
  (OpenAI, Anthropic, Google, Mistral, DeepSeek, Groq) and recorded source
  URLs, check date (2026-12-17), assumptions and honest gaps in
  `docs/PRICING_SOURCES.md`. Key findings:
  - DeepSeek publishes only two priced models (V4 Pro, Flash) at peak/off-peak
    rates; Groq publishes two priced production LLMs (gpt-oss-120B/20B), its
    Llamas are "Contact Sales". No mid-tier prices were invented for either.
  - Mistral publishes no cached-input price for Small 4 / Ministral 3.
  - Batch = 50% is provider-stated for OpenAI, Anthropic, Google, Mistral;
    unpublished for DeepSeek/Groq, so Batch is never assumed there.
- Installed dependencies: zod, recharts, @supabase/supabase-js, resend,
  lucide-react, clsx, tailwind-merge, class-variance-authority,
  @radix-ui/react-slot, @radix-ui/react-label; dev: vitest (+ @types/node 24
  to satisfy Vitest 5 peers).
- Built the deterministic domain core (no UI yet):
  - `src/lib/money.ts` — BigInt micro-dollar arithmetic (exact decimal-string
    price parsing, half-up rounding once per line item) + tests.
  - `src/lib/models/catalog.ts` — typed catalogue (16 models, 6 providers)
    with per-model source, check date, tier justification, `null` for
    unpublished prices + integrity tests.
  - `src/lib/schemas.ts` — Zod contracts for workloads, report input, AI
    intake (nullable fields so unknowns stay explicit), lead capture.
    Cache-hit + cache-write shares must partition ≤100% of input.
  - `src/lib/cost/engine.ts` — waterfall optimiser: baseline → routing/
    downgrade → prompt caching → Batch (async only) → committed capacity
    (explicit 20% assumption, applied last). Levers only apply when they
    save money and the price is published; otherwise reported as skipped
    with a reason. Savings always sum exactly to baseline − optimised.
  - 28 tests passing; `tsc --noEmit` and ESLint clean.
- Initialised git and committed this increment honestly (single Day-1 commit;
  no fabricated history).

### Later the same day (still 2026-12-17): backend, UI, verification

- Backend: `supabase/migrations/0001_init.sql` (reports, leads,
  `ai_spend_ledger` with atomic `reserve_ai_spend`/`settle_ai_spend` RPCs for
  the hard $5/day cap, RLS on with no anon policies); env parsing that lets
  the app run keyless; Supabase service access with a flagged in-memory
  fallback (`persisted: false`); Resend transactional email (no-op with a
  stated reason when unconfigured); AI intake restricted to structured
  extraction with strict JSON + Zod validation; private-field redaction for
  public reports; per-process rate limiter (limitation documented).
- API routes: `POST /api/intake` (validate → rate-limit → configured? →
  reserve budget → call → settle; every failure returns `fallback: "manual"`),
  `POST /api/reports` (server re-runs the deterministic engine, redacts,
  persists, captures lead, emails), `GET /api/reports/[slug]`.
- UI: multi-workload editable form with provider-grouped model selects,
  localStorage draft autosave, AI intake with inferred/missing-field
  indicators and assumptions panel, live results (totals cards, Recharts
  stage + lever charts, per-workload lever audit trail with skip reasons,
  price-source links, the 20% commitment assumption callout), save/share/
  email flow. Public `/r/[slug]` page with `generateMetadata` and dynamic
  OG images (`next/og`); Next 16 `src/proxy.ts` adds API security headers.
- Verification (all on 2026-12-17): 35 Vitest tests pass, ESLint and
  `tsc --noEmit` clean, production build passes. Runtime smoke tests found
  and fixed two real bugs: Satori OG images need single-text/flex children
  (was HTTP 500, now 200 PNG), and a missing report slug returned a streamed
  soft-200 (now a real 404 by loading the report in the page before render).
  One real bug found by the production smoke test: Next bundles route/page
  entries separately, duplicating the in-memory fallback store across module
  copies, so a saved report 404'd on its public page. Fixed by keeping the
  fallback stores on `globalThis` (process-wide) in
  `src/lib/supabase/server.ts`; Supabase removes the fallback entirely.
  Not yet done:
  creating the Supabase/Resend/LLM accounts (none exist yet — see README
  setup), applying the migration, and deploying to Vercel.

## 2026-12-18 — Day-1 setup audit (project already existed)

The Day-1 brief (Next.js App Router + TypeScript + Tailwind + ESLint + `src/`
+ shadcn/ui + Lucide on Windows/VS Code) was audited against the repo instead
of scaffolding over it — everything was already in place from 2026-12-17:
Next 16.5.3, React 19, Tailwind CSS v4 (`src/app/globals.css`), ESLint,
`@/*` path alias (`tsconfig.json`), folder structure
(`app/`, `components/ui/`, `lib/{cost,models,supabase}`), all dependencies in
`package.json`. No files were recreated or overwritten.

Gaps found and filled today:
- `src/components/layout/Navbar.tsx` — responsive global navbar (sticky,
  desktop links row, mobile hamburger panel via `useState`, Lucide
  `Coins`/`Menu`/`X` icons — `lucide-react` was installed but previously unused).
- `src/components/layout/Footer.tsx` — global footer (Server Component) whose
  pricing-check date reads `PRICING_CHECKED_AT` from the catalogue so it
  cannot drift from the prices.
- Both wired into `src/app/layout.tsx` (`Navbar` → `<main>` → `Footer`), so
  every page including `/r/[slug]` gets them; the page-local header/footer in
  `TokenWiseApp.tsx` were removed to avoid duplication, and section ids
  (`#intake`, `#workloads`, `#results`, with `scroll-mt-20` for the sticky
  navbar) were added for the nav anchor links.
- `components.json` — the missing shadcn/ui config (new-york style, neutral
  base colour, CSS variables, `@/components`/`@/lib/utils` aliases, Lucide
  icon library), so future `npx shadcn@latest add ...` commands work.
  Existing `ui/` primitives remain the hand-vendored shadcn-style set.
- Verified: 35 tests pass, ESLint + typecheck clean, production build passes,
  `next dev` smoke-tested (home 200 with navbar/footer rendered). No new
  application pages were created in this increment, per the brief.

## 2026-12-18 (later) — scalable folder restructure

Reorganised `src/lib` (flat files) into domain folders via `git mv` so file
history follows the moves; all 28 importing files were repathed mechanically
and verified by typecheck/tests/build:
- `lib/models/` → `lib/pricing/` (catalogue), `lib/aiIntake.ts` → `lib/ai/intake.ts`,
  `lib/schemas.ts` → `lib/validation/schemas.ts`, `lib/email.ts` → `lib/services/email.ts`,
  `lib/money.ts` → `lib/cost/money.ts`, and `cn/http/env/rateLimit/redaction`
  → `lib/utils/`. `lib/cost/engine.ts` and `lib/supabase/server.ts` stayed.
- New: `lib/types/index.ts` (dependency-free `ProviderId`/`QualityTier` —
  catalogue now imports and re-exports them), `lib/supabase/client.ts`
  (browser anon-client factory; unused by UI for now by design — all data
  flows through API routes), and `index.ts` barrels per lib domain folder.
- `components/ResultsPanel.tsx` → `components/dashboard/ResultsPanel.tsx`;
  the workload fieldset was extracted from `TokenWiseApp.tsx` into
  `components/workload/WorkloadCard.tsx` (controlled, props-only; the
  `InferredBadge` moved with it). `TokenWiseApp` is now purely the container.
- Tests moved into `__tests__/` beside their domains (colocated, still one
  `src/**/*.test.ts` glob). Cost-core independence verified by grep: zero
  `react`/`next`/`components` imports in `cost/`, `pricing/`, `validation/`, `types/`.
- Documented in `docs/ARCHITECTURE.md` (folder responsibilities, dependency
  direction, extension recipes); README tree updated. Historical BUILD_LOG
  entries keep the paths that were correct on their dates.
- Verified: 35 tests pass, lint + typecheck clean, production build passes,
  dev-server smoke test after the move.

## 2026-12-18 (later) — SaaS landing page at `/`, analyser moved to `/calculator`

- `src/app/page.tsx` is now the marketing landing page; the existing analyser
  moved unchanged to `src/app/calculator/page.tsx` (primary CTA target
  everywhere: hero, navbar, preview card, final CTA).
- New `src/components/landing/`: `Hero` (exact brief headline/subheadline,
  primary “Analyze My AI Costs” → `/calculator`, secondary “How It Works” →
  `#how-it-works`), `DashboardPreview`, `HowItWorks` (3 steps), `Benefits`
  (routing, caching, Batch, committed capacity — each with its caveat),
  `ProvidersSection`, `FaqSection` (native `<details>` accordion, no JS
  state), `FinalCta`. Global Navbar/Footer from the root layout frame the page.
- Honesty by construction: no testimonials, customer counts, or fabricated
  statistics anywhere. The dashboard preview is the real engine's output for
  fully disclosed example inputs (labelled “sample calculation” on the card);
  the providers section renders model names/counts computed from
  `lib/pricing/catalog.ts` at render time; the 20% committed figure is
  described as an assumption in the benefits card and FAQ.
- Navbar links updated (How it works / Providers / FAQ + Calculator CTA
  button, desktop and mobile). Guides in `docs/ARCHITECTURE.md` and README
  tree updated for `landing/` and `/calculator`.
- Verified: 35 tests pass, lint + typecheck clean, production build passes
  (`/` and `/calculator` both static), dev-server smoke checks for headline,
  subheadline, CTA hrefs, all sections, provider names/models, FAQ, labelled
  sample numbers ($3,600 → $24 on the disclosed example), and absence of
  testimonial/trusted-by claims.

## 2026-12-18 (later) — pricing dataset contract hardened

Structured the existing catalogue to the dataset brief without inventing any
price (prices still captured 2026-12-17 from official pages):
- Renamed `cacheWrite5mUsdPer1M` → `cacheWriteUsdPer1M` (OpenAI's published
  write is 30-minute, Anthropic's is 5-minute; duration now stated per model
  in `notes`). Engine/test references updated mechanically.
- Added per-entry `verificationStatus` ("verified" | "requires-verification")
  + `verificationNote` to all 16 models, with catalogue tests enforcing:
  verified ⇒ non-null `apiModelId`; requires-verification ⇒ note states what
  is missing. New entries must start as requires-verification.
- Closed the two API-id gaps from official docs fetched today: Anthropic ids
  verified Active on the model-deprecations page (`claude-opus-5-5`,
  `claude-sonnet-5-5`, `claude-haiku-5-5`); Mistral ids from the compare page
  + model pages (`mistral-large-4-0`, `mistral-small-2603`,
  `ministral-3-3b-25-12`, pinned ids with `-latest` aliases noted; Large 4
  context 1M verified, Ministral "256K" left null as the exact count is
  unstated). Mistral tier bases strengthened with the compare-page wording.
- New `docs/MODEL_TIERS.md`: tier-by-task-type routing semantics (flagship /
  mid / smallest), quality-floor mapping, per-provider justification, and the
  honest DeepSeek/Groq two-model gaps. `docs/PRICING_SOURCES.md` gained the
  dataset-contract section (field meanings, null semantics, verification
  legend, 2026-12-18 ID sources) and an ID-recheck checklist item.
- Result: all 16 entries currently "verified"; DeepSeek/Groq still publish
  only two priced models each, documented rather than filled with invented
  mid-tiers. Verified: 36 tests pass, lint + typecheck clean, build passes.
