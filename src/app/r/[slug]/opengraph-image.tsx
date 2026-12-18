import { ImageResponse } from "next/og";
import { formatUsd } from "@/lib/cost/money";
import { getReportBySlug } from "@/lib/supabase/server";
import type { ReportResult } from "@/lib/cost/engine";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TokenWise LLM cost report summary";

/** Dynamic OG image per shared report: shows only redacted totals, never private fields. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const report = await getReportBySlug(slug);
  const result = report ? (report.result as unknown as ReportResult) : null;
  // Satori requires single text children (or flex containers): pre-build strings.
  const headline = result ? `Save ${formatUsd(BigInt(result.totals.savingMonthlyMicro))}/month` : "Report not found";
  const subline = result
    ? `${formatUsd(BigInt(result.totals.baselineMonthlyMicro))} → ${formatUsd(BigInt(result.totals.optimisedMonthlyMicro))} · ${result.totals.savingPercent}% lower · prices checked ${result.pricingCheckedAt}`
    : "This report link is not valid in this environment.";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          height: "100%",
          width: "100%",
          background: "#0f172a",
          color: "#f8fafc",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: "#94a3b8", marginBottom: 16 }}>TokenWise — LLM cost report</div>
        <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>{headline}</div>
        <div style={{ display: "flex", fontSize: 36, color: "#cbd5e1", marginTop: 24 }}>{subline}</div>
      </div>
    ),
    size,
  );
}
