"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReportResult } from "@/lib/cost/engine";
import { formatUsd } from "@/lib/cost/money";
import { PROVIDERS } from "@/lib/pricing/catalog";

function microToDollars(micro: string): number {
  // Display only (charts). Exact figures are always shown from the BigInt
  // strings via formatUsd in the tables/cards; chart axes approximate.
  return Number(BigInt(micro)) / 1_000_000;
}

const leverLabels: Record<string, string> = {
  routing: "Routing / downgrade",
  caching: "Prompt caching",
  batch: "Batch",
  commitment: "Committed capacity (assumed 20%)",
};

export default function ResultsPanel({ result }: { result: ReportResult }) {
  const t = result.totals;

  const stageData = useMemo(
    () =>
      result.workloads.map((w) => ({
        name: w.name.length > 18 ? `${w.name.slice(0, 17)}…` : w.name,
        Baseline: microToDollars(w.baselineMonthlyMicro),
        "After routing": microToDollars(w.afterRoutingMonthlyMicro),
        "After caching": microToDollars(w.afterCachingMonthlyMicro),
        "After Batch": microToDollars(w.afterBatchMonthlyMicro),
        Optimised: microToDollars(w.optimisedMonthlyMicro),
      })),
    [result],
  );

  const leverData = useMemo(() => {
    const sums: Record<string, bigint> = { routing: 0n, caching: 0n, batch: 0n, commitment: 0n };
    for (const w of result.workloads) {
      for (const lever of w.levers) {
        sums[lever.key] = (sums[lever.key] ?? 0n) + BigInt(lever.savingMonthlyMicro);
      }
    }
    return Object.entries(sums)
      .map(([key, micro]) => ({ lever: leverLabels[key], saving: microToDollars(micro.toString()) }))
      .filter((d) => d.saving > 0);
  }, [result]);

  return (
    <div className="space-y-6">
      {/* Totals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Current estimated cost</CardDescription>
            <CardTitle className="text-2xl">{formatUsd(BigInt(t.baselineMonthlyMicro))}/mo</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {formatUsd(BigInt(t.baselineAnnualMicro))}/yr at standard rates
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Optimised estimate</CardDescription>
            <CardTitle className="text-2xl">{formatUsd(BigInt(t.optimisedMonthlyMicro))}/mo</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {formatUsd(BigInt(t.optimisedAnnualMicro))}/yr after applied levers
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Estimated saving</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">{formatUsd(BigInt(t.savingMonthlyMicro))}/mo</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {formatUsd(BigInt(t.savingAnnualMicro))}/yr · {t.savingPercent}% lower
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Prices checked</CardDescription>
            <CardTitle className="text-2xl">{result.pricingCheckedAt}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">Against official provider pricing pages (see sources below)</CardContent>
        </Card>
      </div>

      <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Committed-capacity assumption:</strong> {result.committedCapacityAssumption}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly cost by stage, per workload</CardTitle>
            <CardDescription>Each lever is applied to the previous stage&apos;s subtotal, so savings never double-count.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => `$${v.toLocaleString()}`} />
                  <Tooltip formatter={(value) => [`$${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`, ""]} />
                  <Legend />
                  <Bar dataKey="Baseline" fill="#94a3b8" />
                  <Bar dataKey="Optimised" fill="#059669" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Where the saving comes from</CardTitle>
            <CardDescription>Total monthly saving by lever (applied levers only).</CardDescription>
          </CardHeader>
          <CardContent>
            {leverData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No lever produced a saving for these workloads — see per-workload reasons below.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={leverData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v: number) => `$${v.toLocaleString()}`} />
                    <YAxis type="category" dataKey="lever" width={180} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => [`$${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}/mo`, "Saving"]} />
                    <Bar dataKey="saving" fill="#2563eb" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Per-workload detail */}
      <div className="space-y-4">
        {result.workloads.map((w) => (
          <Card key={w.workloadId}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{w.name}</CardTitle>
                <Badge variant={w.routeKind === "unchanged" ? "secondary" : "success"}>
                  {w.routeKind === "unchanged"
                    ? "No cheaper eligible model"
                    : w.routeKind === "downgrade-same-provider"
                      ? "Downgrade (same provider)"
                      : "Route to another provider"}
                </Badge>
                <Badge variant="outline">
                  {w.currentModel.providerName} {w.currentModel.name} → {w.recommendedModel.providerName} {w.recommendedModel.name}
                </Badge>
              </div>
              <CardDescription>
                {w.requestsPerMonth.toLocaleString()} requests/mo · saves {formatUsd(BigInt(w.totalSavingMonthlyMicro))}/mo ({w.totalSavingPercent}%) ·{" "}
                {formatUsd(BigInt(w.baselineMonthlyMicro))} → {formatUsd(BigInt(w.optimisedMonthlyMicro))}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-1 text-sm">
                {w.levers.map((lever) => (
                  <li key={lever.key} className="flex flex-wrap items-baseline gap-x-2">
                    {lever.applied ? (
                      <span className="text-emerald-700">✓ {lever.label}: saves {formatUsd(BigInt(lever.savingMonthlyMicro))}/mo</span>
                    ) : (
                      <span className="text-muted-foreground">— {lever.label}: not applied. {lever.skippedReason}</span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Token partition used in the optimised scenario (per month): input {BigInt(w.tokensPerMonth.input).toLocaleString()} = cache reads{" "}
                {BigInt(w.tokensPerMonth.cacheRead).toLocaleString()} + cache writes {BigInt(w.tokensPerMonth.cacheWrite).toLocaleString()} + plain{" "}
                {BigInt(w.tokensPerMonth.plainInput).toLocaleString()}; output {BigInt(w.tokensPerMonth.output).toLocaleString()}. Every input token is
                counted exactly once.
              </p>
              <p className="text-xs text-muted-foreground">
                Recommended model price source:{" "}
                <a className="underline" href={w.recommendedModel.pricingSourceUrl} target="_blank" rel="noreferrer">
                  {w.recommendedModel.pricingSourceUrl}
                </a>{" "}
                (checked {w.recommendedModel.pricingCheckedAt})
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Sources & honest gaps */}
      <Card>
        <CardHeader>
          <CardTitle>Price sources</CardTitle>
          <CardDescription>Official provider pricing pages (checked {result.pricingCheckedAt}). Full audit trail: docs/PRICING_SOURCES.md in the repo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {PROVIDERS.map((p) => (
            <div key={p.id}>
              <a className="underline" href={p.pricingSourceUrl} target="_blank" rel="noreferrer">
                {p.name}
              </a>
              {p.catalogueNote ? <span className="text-muted-foreground"> — {p.catalogueNote}</span> : null}
            </div>
          ))}
          <p className="pt-2 text-xs text-muted-foreground">
            The AI intake never calculates costs. All figures above come from the deterministic engine in this codebase working from the catalogue
            prices on these pages.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
