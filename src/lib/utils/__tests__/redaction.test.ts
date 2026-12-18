import { describe, expect, it } from "vitest";
import { assertNoEmailLeak, redactForPublicReport } from "../redaction";
import { calculateReport } from "@/lib/cost/engine";
import type { ReportInput } from "@/lib/validation/schemas";

const input: ReportInput = {
  title: "Acme Corp LLM audit",
  workloads: [
    {
      id: "w1",
      name: "Acme support bot (secret project)",
      currentModelId: "openai-gpt-6.3-astra",
      requestsPerMonth: 10_000,
      avgInputTokensPerRequest: 1_000,
      avgOutputTokensPerRequest: 300,
      cacheHitSharePercent: 0,
      cacheWriteSharePercent: 0,
      latencySensitivity: "interactive",
      qualityRequirement: "balanced",
    },
  ],
  options: { applyPromptCaching: true, applyBatchForAsync: true, applyCommittedCapacity: true },
};

describe("redactForPublicReport", () => {
  it("removes free-text names and title, keeps the auditable numbers", () => {
    const result = calculateReport(input.workloads, input.options);
    const redacted = redactForPublicReport(input, result);
    expect(redacted.title).toBe("TokenWise cost report");
    expect(redacted.input.workloads[0].name).toBe("Workload 1");
    expect(redacted.result.workloads[0].name).toBe("Workload 1");
    expect(redacted.result.totals.baselineMonthlyMicro).toBe(result.totals.baselineMonthlyMicro);
    const serialised = JSON.stringify(redacted);
    expect(serialised).not.toContain("Acme");
    expect(serialised).not.toContain("secret project");
  });

  it("assertNoEmailLeak throws if an email slips into a payload", () => {
    expect(() => assertNoEmailLeak({ note: "contact jane@example.com" })).toThrow();
    expect(() => assertNoEmailLeak({ note: "no emails here" })).not.toThrow();
  });
});
