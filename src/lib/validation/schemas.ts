import { z } from "zod";

/**
 * Single source of truth for every shape crossing a trust boundary:
 * the manual form, the AI intake response, the report API, and the DB row.
 * If it is not valid against these schemas, it does not enter the cost engine.
 */

export const providerIdSchema = z.enum(["openai", "anthropic", "google", "mistral", "deepseek", "groq"]);
export const qualityTierSchema = z.enum(["flagship", "mid", "smallest"]);

export const latencySensitivitySchema = z.enum(["realtime", "interactive", "async"]);
export type LatencySensitivity = z.infer<typeof latencySensitivitySchema>;

/**
 * Minimum quality the user is willing to accept for this workload.
 * Drives which models the engine may recommend (see engine.ts):
 * - "flagship-required": only flagship-tier models are eligible.
 * - "balanced": flagship or mid-tier models are eligible.
 * - "efficient": any tier is eligible.
 */
export const qualityRequirementSchema = z.enum(["flagship-required", "balanced", "efficient"]);
export type QualityRequirement = z.infer<typeof qualityRequirementSchema>;

const nonNegativeInt = z.number().int().nonnegative();
const positiveInt = z.number().int().positive();

export const workloadSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(80),
    /** The model the user believes they run today. Optional: users may not know. */
    currentModelId: z.string().min(1).nullable(),
    /** Defaults applied by the form when the user does not know; the engine treats them as estimates. */
    requestsPerMonth: positiveInt.max(1_000_000_000),
    avgInputTokensPerRequest: positiveInt.max(10_000_000),
    avgOutputTokensPerRequest: positiveInt.max(10_000_000),
    /**
     * Share of input tokens expected to survive as prompt-cache *reads* under the
     * caching lever (0–100). Cache reads, cache writes and plain input are a
     * partition of total input — see the superRefine below. This single rule is
     * what prevents double-counting.
     */
    cacheHitSharePercent: z.number().min(0).max(100),
    /** Share of input tokens written to cache (first use), 0–100. Writes are charged the write price, never also the read price. */
    cacheWriteSharePercent: z.number().min(0).max(100),
    latencySensitivity: latencySensitivitySchema,
    qualityRequirement: qualityRequirementSchema,
  })
  .superRefine((w, ctx) => {
    if (w.cacheHitSharePercent + w.cacheWriteSharePercent > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["cacheWriteSharePercent"],
        message:
          "Cache-hit share + cache-write share cannot exceed 100% of input tokens (they are parts of the same input).",
      });
    }
  });

export type Workload = z.infer<typeof workloadSchema>;

/** Global optimisation toggles applied to a whole report. */
export const optimisationOptionsSchema = z.object({
  applyPromptCaching: z.boolean(),
  /** Batch is only ever *eligible* for async workloads; this toggle is the user's consent to use it there. */
  applyBatchForAsync: z.boolean(),
  /** Committed-capacity scenario. The 20% figure is an explicit modelling assumption, NOT a provider-published price. */
  applyCommittedCapacity: z.boolean(),
});
export type OptimisationOptions = z.infer<typeof optimisationOptionsSchema>;

/** The committed-capacity discount is an assumption we state out loud everywhere it is used. */
export const COMMITTED_CAPACITY_DISCOUNT_PERCENT = 20;
export const COMMITTED_CAPACITY_ASSUMPTION =
  "Committed-capacity scenario assumes a 20% discount on the already-optimised subtotal. This is a modelling assumption chosen for this report — it is not a published price for any provider below. Confirm actual committed-use pricing with the provider before budgeting.";

export const reportInputSchema = z.object({
  title: z.string().trim().min(1).max(120).default("TokenWise report"),
  workloads: z.array(workloadSchema).min(1).max(25),
  options: optimisationOptionsSchema,
});
export type ReportInput = z.infer<typeof reportInputSchema>;

// ---------------------------------------------------------------- AI intake

export const intakeRequestSchema = z.object({
  description: z.string().trim().min(10).max(4_000),
});
export type IntakeRequest = z.infer<typeof intakeRequestSchema>;

/**
 * What the intake LLM may return. Deliberately nullable: a field the model
 * could not determine comes back null and is then listed in `missingFields`
 * for the user to fill in during review — the structured output never
 * invents a volume or token count silently. The form still shows which
 * values were inferred (`inferredFields`) and every value stays editable.
 */
export const intakeResultSchema = z.object({
  workloads: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80).nullable(),
        currentModelId: z.string().min(1).nullable(),
        requestsPerMonth: nonNegativeInt.nullable(),
        avgInputTokensPerRequest: nonNegativeInt.nullable(),
        avgOutputTokensPerRequest: nonNegativeInt.nullable(),
        cacheHitSharePercent: z.number().min(0).max(100).nullable(),
        cacheWriteSharePercent: z.number().min(0).max(100).nullable(),
        latencySensitivity: latencySensitivitySchema.nullable(),
        qualityRequirement: qualityRequirementSchema.nullable(),
      }),
    )
    .min(1)
    .max(10),
  /** Field paths (e.g. "workloads[0].requestsPerMonth") the model estimated rather than read verbatim. */
  inferredFields: z.array(z.string()).max(200),
  /** Human-readable assumptions the user should sanity-check in the review step. */
  assumptions: z.array(z.string().max(300)).max(20),
  /** Field paths the model could not determine; the review form must collect these. */
  missingFields: z.array(z.string()).max(200),
});
export type IntakeResult = z.infer<typeof intakeResultSchema>;

// ---------------------------------------------------------------- Leads / reports

export const leadCaptureSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  /** Explicit opt-in; we never email people who did not tick this. */
  consentToEmail: z.literal(true),
});
export type LeadCapture = z.infer<typeof leadCaptureSchema>;

/** What is persisted for a shareable report: input snapshot + deterministic result, with private fields already redacted by the caller. */
export const storedReportSchema = z.object({
  slug: z.string().min(8).max(64),
  title: z.string().max(120),
  input: reportInputSchema,
  /** Engine output as plain JSON (BigInt serialised to strings by the engine). Kept opaque here; shape is owned by cost/engine.ts. */
  result: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
});
export type StoredReport = z.infer<typeof storedReportSchema>;
