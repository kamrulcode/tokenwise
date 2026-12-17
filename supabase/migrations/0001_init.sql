-- TokenWise initial schema.
-- Money is stored as integer micro-dollars (USD * 1_000_000) in bigint columns
-- so the database never introduces float rounding either. API payloads that
-- already carry micro amounts as strings convert at the service boundary.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- reports
-- One row per calculated report. The public payload stored here has already
-- been through redaction (workload names/title generalised) — see
-- src/lib/redaction.ts. Lead emails are NEVER stored on this table.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) >= 8),
  title text not null,
  input jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists reports_slug_idx on public.reports (slug);

-- ---------------------------------------------------------------- leads
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 254),
  consent_to_email boolean not null default false,
  report_slug text references public.reports (slug) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists leads_email_idx on public.leads (email);

-- ---------------------------------------------------------------- AI spend ledger
-- Hard $5.00/day cap on TokenWise's own LLM (intake) spend.
-- One row per UTC day. `reserved_micro` counts in-flight calls so concurrent
-- requests cannot overshoot the cap between "check" and "spend"; a reservation
-- is converted to `settled_micro` when the call completes (or released on failure).
create table if not exists public.ai_spend_ledger (
  day date primary key,
  reserved_micro bigint not null default 0 check (reserved_micro >= 0),
  settled_micro bigint not null default 0 check (settled_micro >= 0),
  updated_at timestamptz not null default now()
);

-- Atomically reserve `p_cost_micro` for day `p_day` iff it fits under the cap.
-- Returns true when reserved. This single-statement check is what makes the
-- cap "hard": two racing requests serialise on the row lock inside the function.
create or replace function public.reserve_ai_spend(p_day date, p_cost_micro bigint, p_cap_micro bigint)
returns boolean
language plpgsql
as $$
declare
  v_reserved bigint;
  v_settled bigint;
begin
  insert into public.ai_spend_ledger (day, reserved_micro, settled_micro)
  values (p_day, 0, 0)
  on conflict (day) do nothing;

  select reserved_micro, settled_micro
    into v_reserved, v_settled
    from public.ai_spend_ledger
    where day = p_day
    for update;

  if v_settled + v_reserved + p_cost_micro > p_cap_micro then
    return false;
  end if;

  update public.ai_spend_ledger
     set reserved_micro = reserved_micro + p_cost_micro,
         updated_at = now()
   where day = p_day;
  return true;
end;
$$;

-- Move a reservation to settled on success, or release it on failure.
create or replace function public.settle_ai_spend(p_day date, p_cost_micro bigint, p_success boolean)
returns void
language plpgsql
as $$
begin
  update public.ai_spend_ledger
     set reserved_micro = greatest(reserved_micro - p_cost_micro, 0),
         settled_micro = settled_micro + case when p_success then p_cost_micro else 0 end,
         updated_at = now()
   where day = p_day;
end;
$$;

-- ---------------------------------------------------------------- RLS
-- Service-role key (server only) bypasses RLS. Browser anon key gets NO access
-- to these tables by default: all reads/writes go through API routes that
-- validate with Zod first. Enable RLS and grant nothing to anon/authenticated.
alter table public.reports enable row level security;
alter table public.leads enable row level security;
alter table public.ai_spend_ledger enable row level security;
-- Intentionally no policies for anon/authenticated roles.
