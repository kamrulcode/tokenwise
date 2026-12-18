import { randomBytes } from "node:crypto";
import { calculateReport } from "@/lib/cost/engine";
import { sendReportEmail } from "@/lib/services/email";
import { appBaseUrl } from "@/lib/utils/env";
import { jsonError, readJsonBody } from "@/lib/utils/http";
import { clientIpFromRequest, reportRateLimiter } from "@/lib/utils/rateLimit";
import { assertNoEmailLeak, redactForPublicReport } from "@/lib/utils/redaction";
import { leadCaptureSchema, reportInputSchema, type StoredReport } from "@/lib/validation/schemas";
import { insertLead, insertReport } from "@/lib/supabase/server";

/**
 * POST /api/reports — calculate (server-side, authoritative), redact, persist,
 * optionally capture a lead and email the report link.
 *
 * The server never trusts a client-computed result: it re-runs the same
 * deterministic engine from `src/lib/cost/engine.ts` on validated input.
 */
export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const limit = reportRateLimiter.check(`reports:${ip}`);
  if (!limit.allowed) {
    return jsonError(429, "rate_limited", `Too many requests. Try again in ${limit.retryAfterSeconds}s.`, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const body = (await readJsonBody(request)) as { input?: unknown; lead?: unknown } | null;
  const parsedInput = reportInputSchema.safeParse(body?.input);
  if (!parsedInput.success) {
    return jsonError(
      400,
      "invalid_request",
      `Report input is invalid: ${parsedInput.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }

  const parsedLead = body?.lead === undefined ? undefined : leadCaptureSchema.safeParse(body.lead);
  if (parsedLead && !parsedLead.success) {
    return jsonError(400, "invalid_lead", "Please provide a valid email and tick the consent box to receive your report by email.");
  }

  let result;
  try {
    result = calculateReport(parsedInput.data.workloads, parsedInput.data.options);
  } catch (err) {
    return jsonError(400, "calculation_error", err instanceof Error ? err.message : "Calculation failed.");
  }

  const redacted = redactForPublicReport(parsedInput.data, result);
  try {
    assertNoEmailLeak(redacted);
  } catch (err) {
    return jsonError(500, "redaction_error", err instanceof Error ? err.message : "Redaction failed.");
  }

  const slug = randomBytes(8).toString("hex"); // 16 hex chars, unguessable enough for a report link
  const stored: StoredReport = {
    slug,
    title: redacted.title,
    input: redacted.input,
    result: redacted.result as unknown as Record<string, unknown>,
    createdAt: new Date().toISOString(),
  };

  let persisted = false;
  try {
    persisted = await insertReport(stored);
  } catch (err) {
    return jsonError(500, "persistence_error", err instanceof Error ? err.message : "Failed to save report.");
  }

  const reportUrl = `${appBaseUrl()}/r/${slug}`;
  let email: { sent: boolean; reason: string } | undefined;
  if (parsedLead?.success) {
    try {
      await insertLead(parsedLead.data.email, slug);
    } catch {
      // Lead persistence is best-effort here; the report itself is already saved
      // and the share URL is returned either way.
    }
    email = await sendReportEmail({
      to: parsedLead.data.email,
      reportUrl,
      baselineMonthlyMicro: result.totals.baselineMonthlyMicro,
      optimisedMonthlyMicro: result.totals.optimisedMonthlyMicro,
      savingMonthlyMicro: result.totals.savingMonthlyMicro,
      savingPercent: result.totals.savingPercent,
    });
  }

  return Response.json({
    slug,
    url: `/r/${slug}`,
    absoluteUrl: reportUrl,
    persisted,
    email,
    input: redacted.input,
    result: redacted.result,
  });
}
