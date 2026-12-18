import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv, isSupabaseConfigured } from "@/lib/utils/env";
import type { ReportInput, StoredReport } from "@/lib/validation/schemas";
import type { ReportResult } from "@/lib/cost/engine";

/**
 * Server-side data access.
 *
 * When Supabase env vars are absent we fall back to a process-local Map.
 * That fallback exists so the app (and its share URLs) work in local dev and
 * CI without accounts — it is explicitly ephemeral (lost on restart/deploy)
 * and the API responses say `persisted: false` so nobody mistakes it for
 * durable storage. Production deployments set the env vars and run
 * supabase/migrations/0001_init.sql.
 */

export function getServiceClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const env = getEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ------------------------------------------------------------------ reports
// NOTE: the fallback stores live on globalThis, not in module scope. Next.js
// bundles each route/page separately, so a module-level Map in this file can
// exist as several independent copies (the API route writes one copy, the
// page reads another). globalThis is process-wide and survives that.

interface FallbackStores {
  reports: Map<string, StoredReport>;
  spend: Map<string, { reserved: bigint; settled: bigint }>;
}

const stores: FallbackStores = ((globalThis as { __tokenwiseStores?: FallbackStores }).__tokenwiseStores ??=
  { reports: new Map(), spend: new Map() });
const memoryReports = stores.reports;

export async function insertReport(report: StoredReport): Promise<boolean> {
  const client = getServiceClient();
  if (!client) {
    memoryReports.set(report.slug, report);
    return false;
  }
  const { error } = await client.from("reports").insert({
    slug: report.slug,
    title: report.title,
    input: report.input,
    result: report.result,
    created_at: report.createdAt,
  });
  if (error) throw new Error(`Failed to persist report: ${error.message}`);
  return true;
}

export async function getReportBySlug(slug: string): Promise<StoredReport | null> {
  const client = getServiceClient();
  if (!client) return memoryReports.get(slug) ?? null;
  const { data, error } = await client
    .from("reports")
    .select("slug,title,input,result,created_at")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;
  return {
    slug: data.slug as string,
    title: data.title as string,
    input: data.input as ReportInput,
    result: data.result as Record<string, unknown>,
    createdAt: data.created_at as string,
  };
}

// ------------------------------------------------------------------ leads

export async function insertLead(email: string, reportSlug: string | null): Promise<void> {
  const client = getServiceClient();
  if (!client) return; // local fallback: lead capture is acknowledged, not stored durably
  const { error } = await client.from("leads").insert({
    email,
    consent_to_email: true,
    report_slug: reportSlug,
  });
  if (error) throw new Error(`Failed to persist lead: ${error.message}`);
}

// ------------------------------------------------------- AI spend cap ledger

const memorySpend = stores.spend;

function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Reserve budget for one intake call. Returns false when the $5/day cap
 * (reserved + settled + this call) would be exceeded. Fail-closed: any
 * unexpected DB error also returns false so the cap can never be bypassed
 * by an outage — the user just gets the manual form.
 */
export async function reserveAiSpend(costMicro: bigint, capMicro: bigint): Promise<boolean> {
  const day = utcToday();
  const client = getServiceClient();
  if (client) {
    try {
      const { data, error } = await client.rpc("reserve_ai_spend", {
        p_day: day,
        p_cost_micro: Number(costMicro),
        p_cap_micro: Number(capMicro),
      });
      if (error) return false;
      return data === true;
    } catch {
      return false;
    }
  }
  const row = memorySpend.get(day) ?? { reserved: 0n, settled: 0n };
  if (row.reserved + row.settled + costMicro > capMicro) return false;
  row.reserved += costMicro;
  memorySpend.set(day, row);
  return true;
}

export async function settleAiSpend(costMicro: bigint, success: boolean): Promise<void> {
  const day = utcToday();
  const client = getServiceClient();
  if (client) {
    try {
      await client.rpc("settle_ai_spend", {
        p_day: day,
        p_cost_micro: Number(costMicro),
        p_success: success,
      });
    } catch {
      // Best effort: a stuck reservation only makes the cap stricter for the day.
    }
    return;
  }
  const row = memorySpend.get(day);
  if (!row) return;
  row.reserved = row.reserved > costMicro ? row.reserved - costMicro : 0n;
  if (success) row.settled += costMicro;
}

export type { ReportResult, ReportInput };
