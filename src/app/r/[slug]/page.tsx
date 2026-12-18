import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ResultsPanel from "@/components/dashboard/ResultsPanel";
import { Badge } from "@/components/ui/badge";
import type { ReportResult } from "@/lib/cost/engine";
import { formatUsd } from "@/lib/cost/money";
import { getReportBySlug } from "@/lib/supabase/server";
import type { StoredReport } from "@/lib/validation/schemas";

// Memoised so generateMetadata + the page share one fetch per request.
const loadReport = cache(async (slug: string) => getReportBySlug(slug));

function toResult(report: StoredReport): ReportResult {
  return report.result as unknown as ReportResult;
}

export async function generateMetadata({ params }: PageProps<"/r/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const report = await loadReport(slug);
  if (!report) return { title: "Report not found — TokenWise" };
  const result = toResult(report);
  const saving = formatUsd(BigInt(result.totals.savingMonthlyMicro));
  return {
    title: `TokenWise report — save ${saving}/month (${result.totals.savingPercent}%)`,
    description: `Estimated LLM cost ${formatUsd(BigInt(result.totals.baselineMonthlyMicro))}/month → ${formatUsd(BigInt(result.totals.optimisedMonthlyMicro))}/month across ${result.workloads.length} workload(s), from sourced provider pricing checked ${result.pricingCheckedAt}.`,
    openGraph: {
      title: "TokenWise LLM cost report",
      description: `Save ${saving}/month (${result.totals.savingPercent}%) with sourced, deterministic estimates.`,
      type: "website",
    },
  };
}

function ReportContent({ report }: { report: StoredReport }) {
  const result = toResult(report);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xl font-bold">TokenWise report</span>
        <Badge variant="secondary">Public — workload names &amp; title redacted</Badge>
        <Badge variant="outline">Created {new Date(report.createdAt).toLocaleDateString()}</Badge>
      </div>
      <ResultsPanel result={result} />
      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/">
          Create your own TokenWise report
        </Link>
      </p>
    </div>
  );
}

// The report is loaded in the page itself (not under Suspense) on purpose:
// report pages are dynamic anyway, and this lets a missing slug return a
// real HTTP 404 from notFound() instead of a streamed soft-200 shell.
export default async function ReportPage({ params }: PageProps<"/r/[slug]">) {
  const { slug } = await params;
  const report = await loadReport(slug);
  if (!report) notFound();
  return <ReportContent report={report} />;
}
