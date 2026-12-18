import { Resend } from "resend";
import { getEnv, isEmailConfigured } from "@/lib/utils/env";
import { formatUsd } from "@/lib/cost/money";

/**
 * Transactional email via Resend.
 *
 * When RESEND_API_KEY / RESEND_FROM_EMAIL are absent this is a deliberate
 * no-op that reports `sent: false` — the caller still succeeds (the report
 * and share URL work), and the API response tells the UI email was not
 * configured in this environment rather than pretending it was sent.
 */

export interface MonthlyTotalsForEmail {
  baselineMonthlyMicro: bigint;
  optimisedMonthlyMicro: string;
  savingMonthlyMicro: string;
  savingPercent: number;
}

export async function sendReportEmail(args: {
  to: string;
  reportUrl: string;
  /** Monthly totals as micro strings from the engine. */
  baselineMonthlyMicro: string;
  optimisedMonthlyMicro: string;
  savingMonthlyMicro: string;
  savingPercent: number;
}): Promise<{ sent: boolean; reason: string }> {
  if (!isEmailConfigured()) {
    return { sent: false, reason: "Email is not configured in this environment (missing RESEND_API_KEY / RESEND_FROM_EMAIL)." };
  }
  const env = getEnv();
  const resend = new Resend(env.RESEND_API_KEY);
  const baseline = formatUsd(BigInt(args.baselineMonthlyMicro));
  const optimised = formatUsd(BigInt(args.optimisedMonthlyMicro));
  const saving = formatUsd(BigInt(args.savingMonthlyMicro));

  const { error } = await resend.emails.send({
    from: env.RESEND_FROM_EMAIL!,
    to: args.to,
    subject: `Your TokenWise report: save ${saving}/month (${args.savingPercent}%)`,
    text: [
      "Your TokenWise LLM cost report is ready.",
      "",
      `Current estimated cost:      ${baseline}/month`,
      `Optimised estimate:          ${optimised}/month`,
      `Estimated saving:            ${saving}/month (${args.savingPercent}%)`,
      "",
      `View your full report (with every price source and assumption):`,
      args.reportUrl,
      "",
      "Prices were checked against official provider pricing pages — see the sources listed in the report.",
      "You received this email because you asked TokenWise to email you your report.",
    ].join("\n"),
  });

  if (error) {
    return { sent: false, reason: `Resend error: ${error.message}` };
  }
  return { sent: true, reason: "sent" };
}
