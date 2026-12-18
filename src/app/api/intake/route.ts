import { runIntake, IntakeError } from "@/lib/ai/intake";
import { aiDailyCapMicro, aiEstimatedCostPerCallMicro, isAiIntakeConfigured } from "@/lib/utils/env";
import { clientIpFromRequest, intakeRateLimiter } from "@/lib/utils/rateLimit";
import { intakeRequestSchema } from "@/lib/validation/schemas";
import { reserveAiSpend, settleAiSpend } from "@/lib/supabase/server";
import { jsonError, readJsonBody } from "@/lib/utils/http";

/**
 * POST /api/intake — plain-English description -> structured workloads.
 *
 * Failure contract (the UI relies on it): every failure carries
 * `fallback: "manual"` so the client can drop straight into the manual form.
 * Order matters: validate -> rate-limit -> configured? -> reserve $5/day
 * budget -> call model -> settle budget. The budget reservation happens
 * BEFORE the call so concurrent requests cannot overshoot the cap.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const parsed = intakeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "invalid_request", "Please provide a description between 10 and 4,000 characters.", {
      fallback: "manual",
    });
  }

  const ip = clientIpFromRequest(request);
  const limit = intakeRateLimiter.check(`intake:${ip}`);
  if (!limit.allowed) {
    return jsonError(429, "rate_limited", `Too many requests. Try again in ${limit.retryAfterSeconds}s.`, {
      fallback: "manual",
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  if (!isAiIntakeConfigured()) {
    return jsonError(
      503,
      "ai_unavailable",
      "AI intake is not configured in this environment. The manual form below collects the same fields.",
      { fallback: "manual" },
    );
  }

  const costMicro = aiEstimatedCostPerCallMicro();
  const reserved = await reserveAiSpend(costMicro, aiDailyCapMicro());
  if (!reserved) {
    return jsonError(
      429,
      "spend_cap_reached",
      "Today's AI intake budget ($5.00/day hard cap) has been reached. Please use the manual form — it does the same job.",
      { fallback: "manual" },
    );
  }

  try {
    const result = await runIntake(parsed.data.description);
    await settleAiSpend(costMicro, true);
    return Response.json({ result });
  } catch (err) {
    await settleAiSpend(costMicro, false);
    if (err instanceof IntakeError) {
      return jsonError(502, err.code, `${err.message} Please review the manual form instead.`, {
        fallback: "manual",
      });
    }
    return jsonError(500, "internal_error", "Unexpected error during AI intake. Please use the manual form.", {
      fallback: "manual",
    });
  }
}
