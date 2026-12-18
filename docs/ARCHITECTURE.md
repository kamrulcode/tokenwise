# TokenWise structure & responsibilities

Organised by domain, not by file type alone. The rule that makes the app
safe to grow: **cost calculation (`lib/cost`, `lib/pricing`, `lib/validation`)
depends on nothing React/Next-related**, while routes and components are thin
adapters over those pure libraries.

## Tree

```
src/
  app/                        # Routes only — keep these files thin
    page.tsx                  # Landing page → components/landing sections
    calculator/page.tsx       # Cost analyser route → <TokenWiseApp/>
    r/[slug]/                 # Public shared report route
      page.tsx                #   generateMetadata + report (loads in-page for a real 404)
      opengraph-image.tsx     #   dynamic OG image per report
    api/
      intake/route.ts         # POST: description → structured workloads
      reports/route.ts        # POST: calculate server-side, redact, persist, lead+email
      reports/[slug]/route.ts # GET: fetch a saved report
  proxy.ts                    # Next 16 proxy (src root): security headers for /api/*
  components/
    TokenWiseApp.tsx          # Page container: owns state (workloads, options, draft, save flow)
    ui/                       # shadcn/ui-style primitives — no domain knowledge
    layout/                   # Global chrome: Navbar (responsive), Footer
    workload/                 # Workload editing pieces (controlled, props-only)
    dashboard/                # Read-only results views (totals, charts, audit trail)
    landing/                  # Marketing sections (hero, preview, benefits, FAQ…)
  lib/
    types/                    # Shared type vocabulary (depends on NOTHING)
    pricing/                  # Verified price catalogue (+ sources/check date)
    validation/               # Zod schemas for every trust boundary
    cost/                     # Deterministic engine + BigInt money (pure TS)
    ai/                       # LLM intake extraction (never sees prices)
    services/                 # External services (Resend email) — server-only
    supabase/                 # DB clients + spend-cap ledger (server + browser)
    utils/                    # cn, http helpers, env, rate limiting, redaction
supabase/migrations/          # SQL schema + spend-ledger RPCs
docs/                         # ARCHITECTURE (this file), PRICING_SOURCES, BUILD_LOG at root
```

## Folder responsibilities

| Folder | Owns | Must never |
|---|---|---|
| `app/` | Routing, request/response translation, page composition | Contain business maths; trust client-computed money (API routes re-run the engine) |
| `app/api/` | Validate → rate-limit → (spend-cap) → call lib → respond | Call providers directly; skip Zod validation |
| `components/ui/` | Generic accessible primitives (button, input, card…) | Import domain/lib domain logic beyond `utils/cn` |
| `components/layout/` | Navbar/Footer rendered by root layout on every page | Fetch data or own app state |
| `components/workload/` | Controlled workload form pieces (`WorkloadCard`) | Read localStorage, call APIs, or calculate costs — props in, events out |
| `components/dashboard/` | Presenting a `ReportResult` (cards, Recharts, lever audit trail) | Recompute savings differently from the engine (display rounding only, labelled) |
| `components/landing/` | Marketing sections; preview/providers render live-or-catalogue-derived data | Claim testimonials, customer counts, or statistics not computed from disclosed example inputs or the catalogue |
| `components/TokenWiseApp.tsx` | Page state orchestration: intake mapping, draft persistence, save flow | Contain reusable fieldsets (extract to `workload/`) or pricing numbers |
| `lib/types/` | Type-only vocabulary (`ProviderId`, `QualityTier`) | Runtime code or imports from sibling lib folders (keeps the graph acyclic) |
| `lib/pricing/` | The catalogue: prices as decimal strings, `null` = unpublished, source URL + check date per model | Estimate prices, or import React/engine code |
| `lib/validation/` | Zod schemas shared by form, AI output, API and DB shapes | Contain calculation logic |
| `lib/cost/` | `engine.ts` waterfall optimiser + `money.ts` BigInt micro-dollars | Import React, Next, fetch, env, or the AI service (verified by grep in CI-style checks; unit tests run in plain Node) |
| `lib/ai/` | Prompt, provider call, strict JSON parse + schema validation | See or invent prices; return unvalidated output |
| `lib/services/` | Outbound integrations (Resend email) with explicit no-op when unconfigured | Be imported by client components |
| `lib/supabase/` | `server.ts` service-role persistence + atomic spend ledger; `client.ts` browser anon factory (currently unused by UI — all data via API routes) | Expose the service-role key to the browser (`sbp_` key stays server-only) |
| `lib/utils/` | Cross-cutting mechanics: `cn`, HTTP helpers, env parsing, rate limiter, redaction | Domain decisions (pricing, tiers) |

Root-level `src/proxy.ts` is a Next 16 requirement (proxy must sit beside
`app/`), hence it lives outside `app/` despite handling `/api/*` headers.

## Dependency direction

```
app routes ──► components ──► lib (all)
app/api    ──► lib/validation, lib/cost, lib/ai, lib/supabase, lib/services, lib/utils
lib/cost   ──► lib/pricing, lib/validation(types), lib/types     (pure, node-testable)
lib/pricing──► lib/types                                          (data only)
lib/validation ──► (zod only)                                     (types via z.infer)
lib/ai     ──► lib/validation, lib/utils/env                      (no pricing import!)
components ──► ui primitives + lib types/pricing reads for labels (display only)
```

## Tests

Colocated in `__tests__/` next to each domain folder
(`lib/cost/__tests__/`, `lib/pricing/__tests__/`, `lib/validation/__tests__/`,
`lib/ai/__tests__/`, `lib/utils/__tests__/`). Colocation (vs one central
`tests/` dump) keeps a test next to the code it protects when files move, and
the pure-domain test suites (money/engine/catalogue) run in plain Node —
which is itself proof the cost core needs no React.

## How to extend

- **New provider/model:** add rows to `lib/pricing/catalog.ts` from the
  official pricing page only (update `PRICING_CHECKED_AT`, `docs/PRICING_SOURCES.md`, catalogue tests).
- **New optimisation lever:** add a waterfall stage in `lib/cost/engine.ts`
  + invariants in `lib/cost/__tests__/engine.test.ts`; render its outcome generically in `dashboard/`.
- **New page:** new folder under `app/`; shared chrome comes free from the root layout.
- **New form section:** new controlled component in `components/workload/` (props in, events out).
