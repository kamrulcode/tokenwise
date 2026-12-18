import { getEnv } from "@/lib/utils/env";
import { intakeResultSchema, type IntakeResult } from "@/lib/validation/schemas";

/**
 * Plain-English intake.
 *
 * Safety shape (the important part for reviewers):
 * - The LLM's ONLY job is transcription/extraction: turn a paragraph like
 *   "we summarize support tickets, about 40k a month, roughly 2k tokens in,
 *   300 out, on GPT-4o..." into structured workload fields.
 * - It never sees prices and never computes money. All costing happens in
 *   cost/engine.ts from the verified catalogue.
 * - Output must parse as JSON and pass `intakeResultSchema`. Unknown fields
 *   come back null and are surfaced to the user as missing — never guessed.
 * - Fields the model estimated are listed in `inferredFields` and shown in
 *   the UI with an "inferred — check me" marker. Every field stays editable.
 * - Before any call, budget is reserved against the hard $5/day ledger
 *   (supabase/server.ts). If the cap is hit, or AI is unconfigured, or the
 *   model returns invalid JSON, the caller falls back to the manual form.
 */

const SYSTEM_PROMPT = `You extract LLM-usage workload estimates from a user's plain-English description.
Reply with ONLY a JSON object (no markdown fences, no commentary) matching this shape:
{
  "workloads": [{
    "name": string|null,
    "currentModelId": string|null,
    "requestsPerMonth": number|null,
    "avgInputTokensPerRequest": number|null,
    "avgOutputTokensPerRequest": number|null,
    "cacheHitSharePercent": number|null,
    "cacheWriteSharePercent": number|null,
    "latencySensitivity": "realtime"|"interactive"|"async"|null,
    "qualityRequirement": "flagship-required"|"balanced"|"efficient"|null
  }],
  "inferredFields": string[],
  "assumptions": string[],
  "missingFields": string[]
}
Rules:
- Use null for anything the user did not state and you cannot reasonably infer. List every null field path (e.g. "workloads[0].requestsPerMonth") in missingFields.
- When you estimate a value the user did not state exactly, list its field path in inferredFields and explain the estimate briefly in assumptions.
- Numbers must be plain integers (or percents 0-100 for the *SharePercent fields). Never invent a model id: use null unless the user named a model.
- Split the description into separate workloads only when the user clearly describes distinct usage patterns.
- Do NOT estimate costs or prices. You do not know prices; that is not your job.`;

export class IntakeError extends Error {
  constructor(
    message: string,
    public readonly code: "invalid_model_output" | "provider_error" | "timeout",
  ) {
    super(message);
  }
}

/** Extract + validate the JSON object from a model reply. Exported for tests. */
export function parseIntakeJson(raw: string): IntakeResult {
  const trimmed = raw.trim();
  const withoutFences = trimmed.startsWith("```")
    ? trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")
    : trimmed;
  let parsed: unknown;
  try {
    parsed = JSON.parse(withoutFences);
  } catch {
    throw new IntakeError("Model reply was not valid JSON.", "invalid_model_output");
  }
  const result = intakeResultSchema.safeParse(parsed);
  if (!result.success) {
    throw new IntakeError(
      `Model reply failed schema validation: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`,
      "invalid_model_output",
    );
  }
  return result.data;
}

export async function runIntake(description: string): Promise<IntakeResult> {
  const env = getEnv();
  if (!env.LLM_API_KEY || !env.LLM_INTAKE_MODEL) {
    throw new IntakeError("AI intake is not configured (set LLM_API_KEY and LLM_INTAKE_MODEL).", "provider_error");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetch(`${env.LLM_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_INTAKE_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: description },
        ],
        temperature: 0,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new IntakeError("AI intake timed out after 30s.", "timeout");
    }
    throw new IntakeError(`AI intake request failed: ${err instanceof Error ? err.message : String(err)}`, "provider_error");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new IntakeError(`AI provider returned HTTP ${response.status}.`, "provider_error");
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) {
    throw new IntakeError("AI provider returned an empty reply.", "invalid_model_output");
  }
  return parseIntakeJson(content);
}
