import { z } from "zod";
import { parseUsdToMicro } from "@/lib/cost/money";

/**
 * Environment handling.
 *
 * Design rule: TokenWise must run (manual intake, local calculation) with zero
 * keys configured, because keyless reviewers and CI should still be able to
 * use the core product. Each optional integration lights up only when its
 * variables are present; the AI intake additionally fails closed (manual
 * fallback) rather than failing open past the spend cap.
 */
const optional = (schema: z.ZodString) => schema.optional().transform((v) => (v && v.trim().length > 0 ? v : undefined));

const serverEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optional(z.string().url()),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optional(z.string()),
  SUPABASE_SERVICE_ROLE_KEY: optional(z.string()),
  RESEND_API_KEY: optional(z.string()),
  RESEND_FROM_EMAIL: optional(z.string()),
  LLM_API_KEY: optional(z.string()),
  LLM_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  LLM_INTAKE_MODEL: optional(z.string()),
  LLM_DAILY_SPEND_CAP_USD: z.string().default("5.00"),
  LLM_ESTIMATED_COST_PER_CALL_USD: z.string().default("0.01"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Only NEXT_PUBLIC_APP_URL / LLM_BASE_URL can realistically fail parsing;
    // surface a clear message instead of a stack of Zod issues.
    throw new Error(`Invalid environment configuration: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test helper / explicit reset after env changes in tests. */
export function resetEnvCache() {
  cached = null;
}

export const isSupabaseConfigured = () => {
  const env = getEnv();
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
};

export const isEmailConfigured = () => Boolean(getEnv().RESEND_API_KEY && getEnv().RESEND_FROM_EMAIL);

export const isAiIntakeConfigured = () => Boolean(getEnv().LLM_API_KEY && getEnv().LLM_INTAKE_MODEL);

/** Hard daily cap in micro-dollars. Defaults to exactly $5.00/day. */
export function aiDailyCapMicro(): bigint {
  return parseUsdToMicro(getEnv().LLM_DAILY_SPEND_CAP_USD);
}

/** Conservative per-call estimate reserved against the cap before each intake call. */
export function aiEstimatedCostPerCallMicro(): bigint {
  return parseUsdToMicro(getEnv().LLM_ESTIMATED_COST_PER_CALL_USD);
}

export function appBaseUrl(): string {
  return getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
}
