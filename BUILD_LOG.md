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

Next increments (planned, not yet done): Supabase schema + spend-cap ledger,
API routes (intake/report/leads) with rate limiting, UI (multi-workload form,
localStorage, results + Recharts, shareable report page + dynamic OG image),
Resend emails, README, deploy to Vercel.
