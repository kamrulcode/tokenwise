import { describe, expect, it } from "vitest";
import { parseIntakeJson, IntakeError } from "./aiIntake";

const validPayload = {
  workloads: [
    {
      name: "Support summariser",
      currentModelId: null,
      requestsPerMonth: 40000,
      avgInputTokensPerRequest: 2000,
      avgOutputTokensPerRequest: 300,
      cacheHitSharePercent: null,
      cacheWriteSharePercent: null,
      latencySensitivity: "interactive",
      qualityRequirement: null,
    },
  ],
  inferredFields: ["workloads[0].avgInputTokensPerRequest"],
  assumptions: ["Estimated 2,000 input tokens per request from the description."],
  missingFields: ["workloads[0].currentModelId"],
};

describe("parseIntakeJson", () => {
  it("accepts strict JSON and fenced JSON", () => {
    expect(parseIntakeJson(JSON.stringify(validPayload)).workloads[0].requestsPerMonth).toBe(40000);
    expect(parseIntakeJson("```json\n" + JSON.stringify(validPayload) + "\n```").workloads).toHaveLength(1);
  });

  it("rejects non-JSON and schema-invalid replies instead of guessing", () => {
    expect(() => parseIntakeJson("here is your answer!")).toThrow(IntakeError);
    expect(() => parseIntakeJson(JSON.stringify({ workloads: [] }))).toThrow(/schema validation/);
    expect(() =>
      parseIntakeJson(
        JSON.stringify({
          ...validPayload,
          workloads: [{ ...validPayload.workloads[0], latencySensitivity: "whenever" }],
        }),
      ),
    ).toThrow(/schema validation/);
  });
});
