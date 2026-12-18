import type { ReportInput } from "@/lib/validation/schemas";
import type { ReportResult } from "@/lib/cost/engine";

/**
 * Private-field redaction for shareable reports.
 *
 * A public report URL must never leak:
 * - the lead email (it is not part of the report payload at all — leads live
 *   in their own table and are never copied into reports),
 * - free-text workload names and report titles, which often contain company,
 *   client, or project names the user typed in the intake/form.
 *
 * What survives is everything needed to audit the money: volumes, token
 * counts, model ids, prices sources and the savings waterfall. Names are
 * replaced with neutral "Workload 1..N" labels in both input and result so
 * the public view stays internally consistent.
 */
export function redactForPublicReport(
  input: ReportInput,
  result: ReportResult,
): { input: ReportInput; result: ReportResult; title: string } {
  const redactedInput: ReportInput = {
    ...input,
    title: "TokenWise cost report",
    workloads: input.workloads.map((w, i) => ({ ...w, name: `Workload ${i + 1}` })),
  };
  const redactedResult: ReportResult = {
    ...result,
    workloads: result.workloads.map((w, i) => ({ ...w, name: `Workload ${i + 1}` })),
  };
  return { input: redactedInput, result: redactedResult, title: "TokenWise cost report" };
}

/** Defensive scrub: ensure no email-shaped string survives anywhere in a public payload. */
export function assertNoEmailLeak(payload: unknown): void {
  const text = JSON.stringify(payload);
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) {
    throw new Error("Refusing to publish a report payload that contains an email address.");
  }
}
