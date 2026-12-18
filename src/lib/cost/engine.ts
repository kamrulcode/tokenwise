import { getModelById, MODELS, TIER_RANK, type CatalogModel } from "@/lib/pricing/catalog";
import {
  applyDiscountMicro,
  costMicroForTokens,
  parseUsdToMicro,
  savingPercent,
} from "@/lib/cost/money";
import {
  COMMITTED_CAPACITY_ASSUMPTION,
  COMMITTED_CAPACITY_DISCOUNT_PERCENT,
  type OptimisationOptions,
  type Workload,
} from "@/lib/validation/schemas";

/**
 * Deterministic cost engine.
 *
 * Invariants the whole product relies on (all covered by engine.test.ts):
 * 1. The AI never touches money. This module is pure arithmetic over the
 *    verified catalogue — same input always yields the same output.
 * 2. No double counting. Levers are applied as a waterfall on successive
 *    subtotals: baseline → routing/downgrade → prompt caching → Batch →
 *    committed capacity. Each lever's saving is measured against the subtotal
 *    produced by the previous stages, so baseline − optimised always equals
 *    the sum of lever savings.
 * 3. Input tokens are partitioned, never discounted twice. Every input token
 *    is exactly one of: cache read (hit), cache write, or plain input (miss).
 *    Cache shares are validated in schemas.ts to sum to ≤ 100%.
 * 4. A lever is only "applied" when it actually helps and its price is
 *    published. Otherwise it is reported as skipped with a reason — the
 *    report never silently assumes an unpublished discount.
 */

export interface MonthlyMoney {
  /** Micro-dollars as a string so the result is JSON-serialisable (BigInt is not). */
  micro: string;
}

export interface LeverOutcome {
  key: "routing" | "caching" | "batch" | "commitment";
  label: string;
  applied: boolean;
  /** Monthly saving vs the previous waterfall stage. Always >= 0 for applied levers; "0" when skipped. */
  savingMonthlyMicro: string;
  skippedReason: string | null;
}

export interface WorkloadResult {
  workloadId: string;
  name: string;
  currentModel: { id: string; name: string; providerName: string };
  recommendedModel: {
    id: string;
    name: string;
    providerName: string;
    tier: CatalogModel["tier"];
    pricingSourceUrl: string;
    pricingCheckedAt: string;
  };
  routeKind: "unchanged" | "downgrade-same-provider" | "route-cross-provider";
  requestsPerMonth: number;
  /** Waterfall stages, monthly. */
  baselineMonthlyMicro: string;
  afterRoutingMonthlyMicro: string;
  afterCachingMonthlyMicro: string;
  afterBatchMonthlyMicro: string;
  optimisedMonthlyMicro: string;
  totalSavingMonthlyMicro: string;
  totalSavingPercent: number;
  levers: LeverOutcome[];
  /** Token profile actually used, for the report's "show your working" panel. */
  tokensPerMonth: {
    input: string;
    cacheRead: string;
    cacheWrite: string;
    plainInput: string;
    output: string;
  };
}

export interface ReportResult {
  currency: "USD";
  pricingCheckedAt: string;
  workloads: WorkloadResult[];
  totals: {
    baselineMonthlyMicro: string;
    optimisedMonthlyMicro: string;
    savingMonthlyMicro: string;
    savingPercent: number;
    baselineAnnualMicro: string;
    optimisedAnnualMicro: string;
    savingAnnualMicro: string;
  };
  committedCapacityAssumption: string;
}

interface Partition {
  cacheReadTokens: bigint;
  cacheWriteTokens: bigint;
  plainInputTokens: bigint;
}

function monthlyTokens(workload: Workload) {
  const requests = BigInt(workload.requestsPerMonth);
  return {
    input: requests * BigInt(workload.avgInputTokensPerRequest),
    output: requests * BigInt(workload.avgOutputTokensPerRequest),
  };
}

/** Split total input into cache-read / cache-write / plain parts. Shares are percents (may be fractional, e.g. 12.5). */
export function partitionInputTokens(totalInput: bigint, hitSharePercent: number, writeSharePercent: number): Partition {
  const toTokens = (sharePercent: number) => {
    // Basis points keep this integer-exact: 12.34% -> 1234 bp.
    const bp = BigInt(Math.round(sharePercent * 100));
    const numerator = totalInput * bp;
    const q = numerator / 10_000n;
    const r = numerator % 10_000n;
    return r * 2n >= 10_000n ? q + 1n : q;
  };
  let cacheReadTokens = toTokens(hitSharePercent);
  let cacheWriteTokens = toTokens(writeSharePercent);
  if (cacheReadTokens + cacheWriteTokens > totalInput) {
    // Rounding on a tiny total can overshoot by a token; the write share absorbs it.
    cacheWriteTokens = totalInput > cacheReadTokens ? totalInput - cacheReadTokens : 0n;
    if (cacheReadTokens > totalInput) cacheReadTokens = totalInput;
  }
  return {
    cacheReadTokens,
    cacheWriteTokens,
    plainInputTokens: totalInput - cacheReadTokens - cacheWriteTokens,
  };
}

function discountedPriceMicro(priceMicro: bigint, discountPercent: number | null): bigint {
  if (discountPercent === null) return priceMicro;
  return applyDiscountMicro(priceMicro, discountPercent);
}

/** Monthly cost of a workload on a model, under a token partition and an optional Batch discount. */
function monthlyCostMicro(
  model: CatalogModel,
  workload: Workload,
  partition: Partition,
  batchDiscountPercent: number | null,
): bigint {
  const tokens = monthlyTokens(workload);
  const p = model.pricing;
  const inputMicro = discountedPriceMicro(parseUsdToMicro(p.inputUsdPer1M), batchDiscountPercent);
  const outputMicro = discountedPriceMicro(parseUsdToMicro(p.outputUsdPer1M), batchDiscountPercent);
  // Cache-write price: provider-published write price when available; otherwise the
  // standard input price (correct for DeepSeek cache-miss billing and for Gemini's
  // implicit caching, which publishes no separate write price at the check date).
  const writePrice = p.cacheWrite5mUsdPer1M ?? p.inputUsdPer1M;
  const writeMicro = discountedPriceMicro(parseUsdToMicro(writePrice), batchDiscountPercent);
  const hitMicro =
    p.cachedInputUsdPer1M === null
      ? inputMicro
      : discountedPriceMicro(parseUsdToMicro(p.cachedInputUsdPer1M), batchDiscountPercent);

  return (
    costMicroForTokens(partition.cacheReadTokens, hitMicro) +
    costMicroForTokens(partition.cacheWriteTokens, writeMicro) +
    costMicroForTokens(partition.plainInputTokens, inputMicro) +
    costMicroForTokens(tokens.output, outputMicro)
  );
}

function plainPartition(workload: Workload): Partition {
  const { input } = monthlyTokens(workload);
  return { cacheReadTokens: 0n, cacheWriteTokens: 0n, plainInputTokens: input };
}

/** Models the user would accept for this workload, given its quality floor. */
export function eligibleModels(workload: Workload): CatalogModel[] {
  const minRank =
    workload.qualityRequirement === "flagship-required"
      ? TIER_RANK.flagship
      : workload.qualityRequirement === "balanced"
        ? TIER_RANK.mid
        : TIER_RANK.smallest;
  return MODELS.filter((m) => TIER_RANK[m.tier] >= minRank);
}

function cheapestEligibleModel(workload: Workload, partition: Partition): { model: CatalogModel; costMicro: bigint } {
  let best: { model: CatalogModel; costMicro: bigint } | null = null;
  for (const model of eligibleModels(workload)) {
    const costMicro = monthlyCostMicro(model, workload, partition, null);
    if (
      best === null ||
      costMicro < best.costMicro ||
      // Deterministic tie-break so reports never flip between runs.
      (costMicro === best.costMicro &&
        (model.providerId < best.model.providerId ||
          (model.providerId === best.model.providerId && model.id < best.model.id)))
    ) {
      best = { model, costMicro };
    }
  }
  // eligibleModels is never empty (catalogue always has flagship models).
  return best as { model: CatalogModel; costMicro: bigint };
}

export function calculateWorkload(workload: Workload, options: OptimisationOptions): WorkloadResult {
  if (!workload.currentModelId) {
    throw new Error(
      `Workload "${workload.name}" has no current model. Pick the model you run today (or your best guess) before calculating — TokenWise will not invent a baseline.`,
    );
  }
  const currentModel = getModelById(workload.currentModelId);
  if (!currentModel) {
    throw new Error(`Workload "${workload.name}" references unknown model "${workload.currentModelId}".`);
  }

  const tokens = monthlyTokens(workload);
  const plain = plainPartition(workload);
  const levers: LeverOutcome[] = [];

  // ---- Stage 0: baseline (current model, standard rates, nothing optimised)
  const baseline = monthlyCostMicro(currentModel, workload, plain, null);

  // ---- Stage 1: routing / downgrade (cheapest eligible model at standard rates, plain partition)
  const { model: recommended, costMicro: afterRouting } = cheapestEligibleModel(workload, plain);
  const routeKind: WorkloadResult["routeKind"] =
    recommended.id === currentModel.id
      ? "unchanged"
      : recommended.providerId === currentModel.providerId
        ? "downgrade-same-provider"
        : "route-cross-provider";
  levers.push({
    key: "routing",
    label:
      routeKind === "unchanged"
        ? "Your current model is already the cheapest eligible option"
        : routeKind === "downgrade-same-provider"
          ? `Downgrade within ${recommended.providerName} to ${recommended.name}`
          : `Route to ${recommended.providerName} ${recommended.name} (meets your quality floor at lower cost)`,
    applied: afterRouting < baseline,
    savingMonthlyMicro: (baseline - afterRouting).toString(),
    skippedReason: afterRouting < baseline ? null : "No cheaper eligible model was found for this workload's quality floor.",
  });

  // ---- Stage 2: prompt caching (partition the same input tokens; never added on top)
  let activePartition: Partition = plain;
  let afterCaching = afterRouting;
  const cachingSharesPresent = workload.cacheHitSharePercent > 0 || workload.cacheWriteSharePercent > 0;
  if (!options.applyPromptCaching) {
    levers.push({ key: "caching", label: "Prompt caching", applied: false, savingMonthlyMicro: "0", skippedReason: "Disabled in this report's options." });
  } else if (recommended.pricing.cachedInputUsdPer1M === null) {
    levers.push({
      key: "caching",
      label: "Prompt caching",
      applied: false,
      savingMonthlyMicro: "0",
      skippedReason: `${recommended.name} publishes no cached-input price, so caching savings cannot be calculated for it.`,
    });
  } else if (!cachingSharesPresent) {
    levers.push({
      key: "caching",
      label: "Prompt caching",
      applied: false,
      savingMonthlyMicro: "0",
      skippedReason: "No repeated (cacheable) input share was provided for this workload.",
    });
  } else {
    const partitioned = partitionInputTokens(tokens.input, workload.cacheHitSharePercent, workload.cacheWriteSharePercent);
    const partitionedCost = monthlyCostMicro(recommended, workload, partitioned, null);
    if (partitionedCost < afterRouting) {
      activePartition = partitioned;
      afterCaching = partitionedCost;
      levers.push({
        key: "caching",
        label: "Prompt caching",
        applied: true,
        savingMonthlyMicro: (afterRouting - partitionedCost).toString(),
        skippedReason: null,
      });
    } else {
      levers.push({
        key: "caching",
        label: "Prompt caching",
        applied: false,
        savingMonthlyMicro: "0",
        skippedReason:
          "At the shares provided, cache-write charges would outweigh cache-read savings, so caching is not recommended for this workload.",
      });
    }
  }

  // ---- Stage 3: Batch (async workloads only, provider-published discount only)
  let afterBatch = afterCaching;
  if (!options.applyBatchForAsync) {
    levers.push({ key: "batch", label: "Batch processing", applied: false, savingMonthlyMicro: "0", skippedReason: "Disabled in this report's options." });
  } else if (workload.latencySensitivity !== "async") {
    levers.push({
      key: "batch",
      label: "Batch processing",
      applied: false,
      savingMonthlyMicro: "0",
      skippedReason:
        workload.latencySensitivity === "realtime"
          ? "Workload is real-time; Batch processing is asynchronous and would miss its latency needs."
          : "Workload is interactive; Batch processing is asynchronous. Mark it async only if results can wait.",
    });
  } else if (recommended.pricing.batchDiscountPercent === null) {
    levers.push({
      key: "batch",
      label: "Batch processing",
      applied: false,
      savingMonthlyMicro: "0",
      skippedReason: `${recommended.providerName} publishes no Batch price for ${recommended.name} at the check date, so no Batch saving is assumed.`,
    });
  } else {
    const batchCost = monthlyCostMicro(recommended, workload, activePartition, recommended.pricing.batchDiscountPercent);
    afterBatch = batchCost;
    levers.push({
      key: "batch",
      label: `Batch processing (${recommended.pricing.batchDiscountPercent}% provider-published discount)`,
      applied: true,
      savingMonthlyMicro: (afterCaching - batchCost).toString(),
      skippedReason: null,
    });
  }

  // ---- Stage 4: committed capacity (explicit 20% ASSUMPTION on the optimised subtotal)
  let optimised = afterBatch;
  if (options.applyCommittedCapacity) {
    optimised = applyDiscountMicro(afterBatch, COMMITTED_CAPACITY_DISCOUNT_PERCENT);
    levers.push({
      key: "commitment",
      label: `Committed capacity (assumed ${COMMITTED_CAPACITY_DISCOUNT_PERCENT}% — see assumption note)`,
      applied: true,
      savingMonthlyMicro: (afterBatch - optimised).toString(),
      skippedReason: null,
    });
  } else {
    levers.push({
      key: "commitment",
      label: "Committed capacity",
      applied: false,
      savingMonthlyMicro: "0",
      skippedReason: "Disabled in this report's options.",
    });
  }

  const totalSaving = baseline - optimised;
  return {
    workloadId: workload.id,
    name: workload.name,
    currentModel: { id: currentModel.id, name: currentModel.name, providerName: currentModel.providerName },
    recommendedModel: {
      id: recommended.id,
      name: recommended.name,
      providerName: recommended.providerName,
      tier: recommended.tier,
      pricingSourceUrl: recommended.pricingSourceUrl,
      pricingCheckedAt: recommended.pricingCheckedAt,
    },
    routeKind,
    requestsPerMonth: workload.requestsPerMonth,
    baselineMonthlyMicro: baseline.toString(),
    afterRoutingMonthlyMicro: afterRouting.toString(),
    afterCachingMonthlyMicro: afterCaching.toString(),
    afterBatchMonthlyMicro: afterBatch.toString(),
    optimisedMonthlyMicro: optimised.toString(),
    totalSavingMonthlyMicro: totalSaving.toString(),
    totalSavingPercent: savingPercent(baseline, optimised),
    levers,
    tokensPerMonth: {
      input: tokens.input.toString(),
      cacheRead: activePartition.cacheReadTokens.toString(),
      cacheWrite: activePartition.cacheWriteTokens.toString(),
      plainInput: activePartition.plainInputTokens.toString(),
      output: tokens.output.toString(),
    },
  };
}

export function calculateReport(workloads: Workload[], options: OptimisationOptions): ReportResult {
  const results = workloads.map((w) => calculateWorkload(w, options));
  const sum = (pick: (r: WorkloadResult) => bigint) => results.reduce((acc, r) => acc + pick(r), 0n);
  const baseline = sum((r) => BigInt(r.baselineMonthlyMicro));
  const optimised = sum((r) => BigInt(r.optimisedMonthlyMicro));
  return {
    currency: "USD",
    pricingCheckedAt: "2026-12-17",
    workloads: results,
    totals: {
      baselineMonthlyMicro: baseline.toString(),
      optimisedMonthlyMicro: optimised.toString(),
      savingMonthlyMicro: (baseline - optimised).toString(),
      savingPercent: savingPercent(baseline, optimised),
      baselineAnnualMicro: (baseline * 12n).toString(),
      optimisedAnnualMicro: (optimised * 12n).toString(),
      savingAnnualMicro: ((baseline - optimised) * 12n).toString(),
    },
    committedCapacityAssumption: COMMITTED_CAPACITY_ASSUMPTION,
  };
}
