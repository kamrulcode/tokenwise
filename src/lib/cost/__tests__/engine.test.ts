import { describe, expect, it } from "vitest";
import { calculateReport, calculateWorkload, partitionInputTokens } from "../engine";
import type { OptimisationOptions, Workload } from "@/lib/validation/schemas";

const allOn: OptimisationOptions = {
  applyPromptCaching: true,
  applyBatchForAsync: true,
  applyCommittedCapacity: true,
};

function workload(overrides: Partial<Workload> = {}): Workload {
  return {
    id: "w1",
    name: "Support summariser",
    currentModelId: "openai-gpt-6.3-astra",
    requestsPerMonth: 100_000,
    avgInputTokensPerRequest: 2_000,
    avgOutputTokensPerRequest: 500,
    cacheHitSharePercent: 0,
    cacheWriteSharePercent: 0,
    latencySensitivity: "interactive",
    qualityRequirement: "balanced",
    ...overrides,
  };
}

describe("partitionInputTokens", () => {
  it("partitions input exactly, with no token created or destroyed", () => {
    const p = partitionInputTokens(1_000_000n, 40, 10);
    expect(p.cacheReadTokens).toBe(400_000n);
    expect(p.cacheWriteTokens).toBe(100_000n);
    expect(p.plainInputTokens).toBe(500_000n);
    expect(p.cacheReadTokens + p.cacheWriteTokens + p.plainInputTokens).toBe(1_000_000n);
  });

  it("handles fractional shares", () => {
    const p = partitionInputTokens(1_000n, 12.5, 0);
    expect(p.cacheReadTokens).toBe(125n);
    expect(p.plainInputTokens).toBe(875n);
  });
});

describe("calculateWorkload waterfall", () => {
  it("baseline uses the current model's standard rates on all tokens", () => {
    // 100k req * (2000 in @ $8/1M + 500 out @ $40/1M) = 100k * ($0.016 + $0.020) = $3,600
    const r = calculateWorkload(workload(), { ...allOn, applyCommittedCapacity: false });
    expect(r.baselineMonthlyMicro).toBe((3_600n * 1_000_000n).toString());
  });

  it("routing picks the cheapest eligible model and savings sum exactly (no double counting)", () => {
    const r = calculateWorkload(
      workload({
        cacheHitSharePercent: 50,
        cacheWriteSharePercent: 5,
        latencySensitivity: "async",
      }),
      allOn,
    );
    const leverSum = r.levers.reduce((acc, l) => acc + BigInt(l.savingMonthlyMicro), 0n);
    expect(leverSum).toBe(BigInt(r.baselineMonthlyMicro) - BigInt(r.optimisedMonthlyMicro));
    expect(leverSum).toBe(BigInt(r.totalSavingMonthlyMicro));
    // Each stage is non-increasing.
    const stages = [
      BigInt(r.baselineMonthlyMicro),
      BigInt(r.afterRoutingMonthlyMicro),
      BigInt(r.afterCachingMonthlyMicro),
      BigInt(r.afterBatchMonthlyMicro),
      BigInt(r.optimisedMonthlyMicro),
    ];
    for (let i = 1; i < stages.length; i++) expect(stages[i]).toBeLessThanOrEqual(stages[i - 1]);
  });

  it("committed capacity is exactly 20% of the already-optimised subtotal", () => {
    const r = calculateWorkload(workload(), allOn);
    const commitment = r.levers.find((l) => l.key === "commitment")!;
    expect(commitment.applied).toBe(true);
    const afterBatch = BigInt(r.afterBatchMonthlyMicro);
    expect(BigInt(commitment.savingMonthlyMicro)).toBe((afterBatch * 20n) / 100n);
  });

  it("respects the quality floor: flagship-required never downgrades below flagship tier", () => {
    const r = calculateWorkload(workload({ qualityRequirement: "flagship-required" }), allOn);
    expect(r.recommendedModel.tier).toBe("flagship");
  });

  it("efficient quality may route to the smallest tier", () => {
    const r = calculateWorkload(workload({ qualityRequirement: "efficient" }), allOn);
    expect(r.recommendedModel.tier).toBe("smallest");
  });

  it("Batch is never applied to realtime/interactive workloads", () => {
    for (const latencySensitivity of ["realtime", "interactive"] as const) {
      const r = calculateWorkload(workload({ latencySensitivity }), allOn);
      const batch = r.levers.find((l) => l.key === "batch")!;
      expect(batch.applied).toBe(false);
      expect(batch.savingMonthlyMicro).toBe("0");
      expect(batch.skippedReason).toMatch(/asynchronous/);
    }
  });

  it("Batch is skipped with a reason when the provider publishes no Batch price", () => {
    // GPT-OSS 120B is the cheapest *flagship* by standard rates (input/output
    // $0.33/$0.71), so a flagship-required async workload routes to Groq —
    // which publishes no Batch price, so Batch must be skipped with a reason.
    const r = calculateWorkload(
      workload({
        currentModelId: "groq-gpt-oss-120b",
        qualityRequirement: "flagship-required",
        latencySensitivity: "async",
      }),
      allOn,
    );
    expect(r.recommendedModel.id).toBe("groq-gpt-oss-120b");
    const batch = r.levers.find((l) => l.key === "batch")!;
    expect(batch.applied).toBe(false);
    expect(batch.skippedReason).toMatch(/publishes no Batch price/);
  });

  it("caching is skipped when write charges would outweigh read savings", () => {
    // Tiny hit share + large write share on Anthropic-style 1.25x writes:
    // use OpenAI Astra as current and flagship-required so routing stays put.
    const r = calculateWorkload(
      workload({
        qualityRequirement: "flagship-required",
        cacheHitSharePercent: 1,
        cacheWriteSharePercent: 50,
      }),
      allOn,
    );
    const caching = r.levers.find((l) => l.key === "caching")!;
    expect(caching.applied).toBe(false);
    expect(caching.savingMonthlyMicro).toBe("0");
    expect(r.afterCachingMonthlyMicro).toBe(r.afterRoutingMonthlyMicro);
  });

  it("caching is skipped (with reason) for models with no published cached-input price", () => {
    const r = calculateWorkload(
      workload({
        currentModelId: "mistral-small-4",
        qualityRequirement: "efficient",
        cacheHitSharePercent: 80,
        cacheWriteSharePercent: 0,
      }),
      allOn,
    );
    // The recommended model for this profile is Ministral 3 (also no cached price).
    const caching = r.levers.find((l) => l.key === "caching")!;
    expect(caching.applied).toBe(false);
    expect(caching.skippedReason).toMatch(/publishes no cached-input price/);
  });

  it("throws instead of inventing a baseline when the current model is unknown", () => {
    expect(() => calculateWorkload(workload({ currentModelId: null }), allOn)).toThrow(/no current model/);
    expect(() => calculateWorkload(workload({ currentModelId: "made-up-model" }), allOn)).toThrow(/unknown model/);
  });
});

describe("calculateReport totals", () => {
  it("sums workloads and annualises by exactly 12x", () => {
    const report = calculateReport(
      [workload(), workload({ id: "w2", name: "Batch jobs", latencySensitivity: "async" })],
      allOn,
    );
    expect(report.workloads).toHaveLength(2);
    expect(BigInt(report.totals.baselineAnnualMicro)).toBe(BigInt(report.totals.baselineMonthlyMicro) * 12n);
    expect(BigInt(report.totals.savingMonthlyMicro)).toBe(
      BigInt(report.totals.baselineMonthlyMicro) - BigInt(report.totals.optimisedMonthlyMicro),
    );
  });
});
