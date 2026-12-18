import { describe, expect, it } from "vitest";
import { intakeResultSchema, leadCaptureSchema, reportInputSchema } from "../schemas";

const validWorkload = {
  id: "w1",
  name: "Support summariser",
  currentModelId: "openai-gpt-6.3-astra",
  requestsPerMonth: 10_000,
  avgInputTokensPerRequest: 1_000,
  avgOutputTokensPerRequest: 300,
  cacheHitSharePercent: 40,
  cacheWriteSharePercent: 10,
  latencySensitivity: "interactive" as const,
  qualityRequirement: "balanced" as const,
};

describe("workload partition rule", () => {
  it("accepts cache shares that partition input; rejects shares over 100%", () => {
    const ok = reportInputSchema.safeParse({
      workloads: [validWorkload],
      options: { applyPromptCaching: true, applyBatchForAsync: true, applyCommittedCapacity: false },
    });
    expect(ok.success).toBe(true);

    const bad = reportInputSchema.safeParse({
      workloads: [{ ...validWorkload, cacheHitSharePercent: 80, cacheWriteSharePercent: 40 }],
      options: { applyPromptCaching: true, applyBatchForAsync: true, applyCommittedCapacity: false },
    });
    expect(bad.success).toBe(false);
  });
});

describe("leadCaptureSchema", () => {
  it("requires a valid email and explicit consent", () => {
    expect(leadCaptureSchema.safeParse({ email: "User@Example.com", consentToEmail: true }).success).toBe(true);
    expect(leadCaptureSchema.safeParse({ email: "not-an-email", consentToEmail: true }).success).toBe(false);
    expect(leadCaptureSchema.safeParse({ email: "a@b.com", consentToEmail: false }).success).toBe(false);
  });
});

describe("intakeResultSchema", () => {
  it("allows null fields (unknowns stay explicit for the review step)", () => {
    const parsed = intakeResultSchema.safeParse({
      workloads: [
        {
          name: "Chat assistant",
          currentModelId: null,
          requestsPerMonth: null,
          avgInputTokensPerRequest: 1500,
          avgOutputTokensPerRequest: null,
          cacheHitSharePercent: null,
          cacheWriteSharePercent: null,
          latencySensitivity: "interactive",
          qualityRequirement: null,
        },
      ],
      inferredFields: ["workloads[0].avgInputTokensPerRequest"],
      assumptions: ["Assumed 1,500 input tokens per request."],
      missingFields: ["workloads[0].requestsPerMonth"],
    });
    expect(parsed.success).toBe(true);
  });
});
