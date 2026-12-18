import Link from "next/link";
import { ArrowRight, TrendingDown } from "lucide-react";
import { calculateReport } from "@/lib/cost/engine";
import { formatUsd } from "@/lib/cost/money";
import type { Workload } from "@/lib/validation/schemas";

/**
 * Product preview on the landing page.
 *
 * Honesty contract: this is NOT a screenshot of a customer and NOT a mock
 * with invented numbers. It is the real deterministic engine's output for
 * the clearly-disclosed example workload below, computed at render time.
 * Change the example inputs and every number here changes with them.
 */
const EXAMPLE_WORKLOAD: Workload = {
  id: "landing-example",
  name: "Example workload (ticket summariser)",
  currentModelId: "openai-gpt-6.3-astra",
  requestsPerMonth: 100_000,
  avgInputTokensPerRequest: 2_000,
  avgOutputTokensPerRequest: 500,
  cacheHitSharePercent: 40,
  cacheWriteSharePercent: 5,
  latencySensitivity: "async",
  qualityRequirement: "balanced",
};

export default function DashboardPreview() {
  const result = calculateReport([EXAMPLE_WORKLOAD], {
    applyPromptCaching: true,
    applyBatchForAsync: true,
    applyCommittedCapacity: true,
  });
  const workload = result.workloads[0];
  const totalSaving = BigInt(workload.totalSavingMonthlyMicro);
  const appliedLevers = workload.levers.filter((l) => l.applied && BigInt(l.savingMonthlyMicro) > 0n);

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-xl">
      {/* Browser chrome */}
      <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
        <span className="size-3 rounded-full bg-red-400" aria-hidden />
        <span className="size-3 rounded-full bg-amber-400" aria-hidden />
        <span className="size-3 rounded-full bg-emerald-400" aria-hidden />
        <span className="ml-3 text-xs text-muted-foreground">TokenWise dashboard — sample calculation</span>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Current</p>
            <p className="mt-1 text-lg font-bold sm:text-xl">{formatUsd(BigInt(workload.baselineMonthlyMicro))}/mo</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Optimised</p>
            <p className="mt-1 text-lg font-bold text-emerald-700 sm:text-xl">
              {formatUsd(BigInt(workload.optimisedMonthlyMicro))}/mo
            </p>
          </div>
          <div>
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <TrendingDown className="size-3" aria-hidden /> Saving
            </p>
            <p className="mt-1 text-lg font-bold text-emerald-700 sm:text-xl">
              {formatUsd(totalSaving)}/mo
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {appliedLevers.map((lever) => {
            const saving = BigInt(lever.savingMonthlyMicro);
            const pct = totalSaving > 0n ? Math.round((Number(saving) / Number(totalSaving)) * 100) : 0;
            return (
              <div key={lever.key}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate text-muted-foreground">{lever.label}</span>
                  <span className="shrink-0 font-medium">{formatUsd(saving)}/mo</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(pct, 2)}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground">
          Recommended: <span className="font-medium text-foreground">{workload.recommendedModel.providerName} {workload.recommendedModel.name}</span> —{" "}
          {workload.routeKind === "route-cross-provider"
            ? "routed from your chosen model while respecting your quality floor"
            : workload.routeKind === "downgrade-same-provider"
              ? "a lower-cost tier from the same provider"
              : "your current model is already the cheapest eligible option"}.
        </p>

        <div className="rounded-md bg-muted/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
          Example inputs: 100,000 requests/month · 2,000 input + 500 output tokens/request · currently GPT-6.3 Astra ·
          async · balanced quality floor · 40% cache-hit share. Computed by TokenWise&apos;s engine from sourced
          catalogue prices — try your own numbers in the calculator.
        </div>

        <Link
          href="/calculator"
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Run your own analysis
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
