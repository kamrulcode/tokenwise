"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import ResultsPanel from "@/components/ResultsPanel";
import { calculateReport, type ReportResult } from "@/lib/cost/engine";
import { getModelById, MODELS, PROVIDERS } from "@/lib/models/catalog";
import {
  COMMITTED_CAPACITY_ASSUMPTION,
  reportInputSchema,
  type OptimisationOptions,
  type Workload,
} from "@/lib/schemas";

const STORAGE_KEY = "tokenwise-draft-v1";

const defaultWorkload = (): Workload => ({
  id: `w-${Math.random().toString(36).slice(2, 9)}`,
  name: "Support ticket summariser",
  currentModelId: "openai-gpt-6.3-astra",
  requestsPerMonth: 100_000,
  avgInputTokensPerRequest: 2_000,
  avgOutputTokensPerRequest: 500,
  cacheHitSharePercent: 40,
  cacheWriteSharePercent: 5,
  latencySensitivity: "interactive",
  qualityRequirement: "balanced",
});

const defaultOptions: OptimisationOptions = {
  applyPromptCaching: true,
  applyBatchForAsync: true,
  applyCommittedCapacity: true,
};

interface Draft {
  title: string;
  workloads: Workload[];
  options: OptimisationOptions;
}

function InferredBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Badge variant="warning" className="ml-2 align-middle">
      inferred — please check
    </Badge>
  );
}

export default function TokenWiseApp() {
  const [title, setTitle] = useState("My LLM cost optimisation");
  const [workloads, setWorkloads] = useState<Workload[]>([defaultWorkload()]);
  const [options, setOptions] = useState<OptimisationOptions>(defaultOptions);
  const [intakeText, setIntakeText] = useState("");
  const [intakeStatus, setIntakeStatus] = useState<"idle" | "loading" | "error" | "done">("idle");
  const [intakeMessage, setIntakeMessage] = useState<string | null>(null);
  const [inferredFields, setInferredFields] = useState<string[]>([]);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const hydrated = useRef(false);

  // ---- localStorage persistence (draft autosaves in the browser)
  // One-time hydration from browser storage after mount. This is the textbook
  // "sync with an external system" effect case; the initial render uses
  // defaults on both server and client to avoid hydration mismatch.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Draft;
        if (draft.workloads?.length) {
          /* eslint-disable react-hooks/set-state-in-effect -- one-time localStorage hydration, see comment above */
          setTitle(draft.title ?? title);
          setWorkloads(draft.workloads);
          setOptions(draft.options ?? defaultOptions);
          /* eslint-enable react-hooks/set-state-in-effect */
        }
      }
    } catch {
      // Corrupt draft: keep defaults rather than crash the page.
    }
    hydrated.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ title, workloads, options } satisfies Draft));
    } catch {
      // Storage full/blocked: draft stays in memory for this session.
    }
  }, [title, workloads, options]);

  // ---- deterministic result (same engine the API runs server-side)
  const { result, calcError } = useMemo((): { result: ReportResult | null; calcError: string | null } => {
    const parsed = reportInputSchema.safeParse({ title, workloads, options });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { result: null, calcError: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid input." };
    }
    try {
      return { result: calculateReport(parsed.data.workloads, parsed.data.options), calcError: null };
    } catch (err) {
      return { result: null, calcError: err instanceof Error ? err.message : "Calculation failed." };
    }
  }, [title, workloads, options]);

  const isInferred = (workloadIndex: number, field: keyof Workload) =>
    inferredFields.includes(`workloads[${workloadIndex}].${field}`);

  function updateWorkload(id: string, patch: Partial<Workload>) {
    setWorkloads((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }

  function removeWorkload(id: string) {
    setWorkloads((prev) => (prev.length <= 1 ? prev : prev.filter((w) => w.id !== id)));
  }

  async function handleIntake() {
    setIntakeStatus("loading");
    setIntakeMessage(null);
    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: intakeText }),
      });
      const body = (await res.json()) as {
        result?: {
          workloads: Array<Record<string, unknown>>;
          inferredFields: string[];
          assumptions: string[];
          missingFields: string[];
        };
        error?: { message?: string };
      };
      if (!res.ok || !body.result) {
        setIntakeStatus("error");
        setIntakeMessage(
          body.error?.message ??
            "AI intake is unavailable right now. No problem — fill the manual form below; it asks for exactly the same fields.",
        );
        return;
      }
      const mapped: Workload[] = body.result.workloads.map((w, i) => {
        const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
        const modelId = typeof w.currentModelId === "string" && getModelById(w.currentModelId) ? w.currentModelId : null;
        return {
          id: `ai-${i}-${Math.random().toString(36).slice(2, 7)}`,
          name: typeof w.name === "string" && w.name ? w.name : `Workload ${i + 1}`,
          currentModelId: modelId,
          // Nulls become editable starting points ONLY; they are flagged via
          // inferred/missing fields below so the user reviews before trusting.
          requestsPerMonth: Math.max(1, Math.round(num(w.requestsPerMonth, 10_000))),
          avgInputTokensPerRequest: Math.max(1, Math.round(num(w.avgInputTokensPerRequest, 1_000))),
          avgOutputTokensPerRequest: Math.max(1, Math.round(num(w.avgOutputTokensPerRequest, 300))),
          cacheHitSharePercent: num(w.cacheHitSharePercent, 0),
          cacheWriteSharePercent: num(w.cacheWriteSharePercent, 0),
          latencySensitivity:
            w.latencySensitivity === "async" || w.latencySensitivity === "realtime" ? w.latencySensitivity : "interactive",
          qualityRequirement:
            w.qualityRequirement === "flagship-required" || w.qualityRequirement === "efficient"
              ? w.qualityRequirement
              : "balanced",
        };
      });
      setWorkloads(mapped);
      setInferredFields(body.result.inferredFields);
      setAssumptions(body.result.assumptions);
      setMissingFields(body.result.missingFields);
      setIntakeStatus("done");
      setIntakeMessage("Review the extracted workloads below — amber badges mark values the AI inferred or could not determine.");
    } catch {
      setIntakeStatus("error");
      setIntakeMessage("Could not reach the intake service. The manual form below collects the same fields.");
    }
  }

  async function handleSave() {
    setSaveState("saving");
    setSaveMessage(null);
    setSavedUrl(null);
    const wantEmail = email.trim().length > 0;
    if (wantEmail && !consent) {
      setSaveState("error");
      setSaveMessage("Tick the consent box if you want your report emailed to you.");
      return;
    }
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { title, workloads, options },
          ...(wantEmail ? { lead: { email: email.trim(), consentToEmail: true } } : {}),
        }),
      });
      const body = (await res.json()) as {
        absoluteUrl?: string;
        persisted?: boolean;
        email?: { sent: boolean; reason: string };
        error?: { message?: string };
      };
      if (!res.ok || !body.absoluteUrl) {
        setSaveState("error");
        setSaveMessage(body.error?.message ?? "Could not save this report.");
        return;
      }
      setSavedUrl(body.absoluteUrl);
      setSaveState("saved");
      setSaveMessage(
        body.persisted
          ? wantEmail && body.email && !body.email.sent
            ? `Report saved. Email was not sent in this environment (${body.email.reason}) — use the link below.`
            : "Report saved. Share the link below — workload names and titles are redacted on public views."
          : "Report calculated. This environment has no database configured, so this link works for this session only — see README setup to enable durable reports.",
      );
    } catch {
      setSaveState("error");
      setSaveMessage("Could not reach the server to save this report.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8">
      <header className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold tracking-tight">TokenWise</span>
          <Badge>LLM cost optimiser</Badge>
        </div>
        <p className="max-w-3xl text-muted-foreground">
          Estimate what your LLM workloads cost today, then see — with every price sourced from official provider pages —
          what model routing/downgrades, prompt caching, Batch, and committed capacity could save. The AI only helps
          describe your workloads; <strong>all money maths is deterministic code you can audit</strong>.
        </p>
      </header>

      {/* ---------------- AI intake */}
      <Card>
        <CardHeader>
          <CardTitle>1 · Describe your usage (optional AI help)</CardTitle>
          <CardDescription>
            Plain English is fine, e.g. “We summarise ~40k support tickets a month, about 2k tokens in and 300 out, answers
            can wait a few minutes.” The AI extracts structured fields for the review form below; it never sees prices.
            If AI is unavailable — including when its hard $5/day budget is spent — use the manual form; it asks for the
            same fields.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={intakeText}
            onChange={(e) => setIntakeText(e.target.value)}
            rows={4}
            placeholder="Describe your workloads: volumes, roughly how long prompts/outputs are, which model you use today, and whether results can wait (async) or must be instant."
            aria-label="Describe your LLM usage in plain English"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleIntake} disabled={intakeStatus === "loading" || intakeText.trim().length < 10}>
              {intakeStatus === "loading" ? "Extracting…" : "Extract workloads with AI"}
            </Button>
            {intakeMessage ? (
              <p className={intakeStatus === "error" ? "text-sm text-destructive" : intakeStatus === "done" ? "text-sm text-emerald-700" : "text-sm text-muted-foreground"} role="status">
                {intakeMessage}
              </p>
            ) : null}
          </div>
          {assumptions.length > 0 ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <strong>AI assumptions to check:</strong>
              <ul className="mt-1 list-disc pl-5">
                {assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {missingFields.length > 0 ? (
            <p className="text-sm text-amber-800">
              The AI could not determine: {missingFields.join(", ")}. Fill those in below.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* ---------------- Manual / review form */}
      <Card>
        <CardHeader>
          <CardTitle>2 · Your workloads (review &amp; edit)</CardTitle>
          <CardDescription>
            <span className="mr-2">Your draft autosaves to this browser (localStorage).</span>
            Cache-hit + cache-write shares are parts of the same input tokens and must add up to at most 100%.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="max-w-md space-y-2">
            <Label htmlFor="report-title">Report title (private — redacted on shared links)</Label>
            <Input id="report-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </div>

          {workloads.map((w, i) => (
            <fieldset key={w.id} className="space-y-4 rounded-lg border p-4">
              <legend className="px-2 text-sm font-semibold">Workload {i + 1}</legend>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor={`name-${w.id}`}>Name<InferredBadge show={isInferred(i, "name")} /></Label>
                  <Input id={`name-${w.id}`} value={w.name} onChange={(e) => updateWorkload(w.id, { name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`model-${w.id}`}>Model you run today<InferredBadge show={isInferred(i, "currentModelId")} /></Label>
                  <Select
                    id={`model-${w.id}`}
                    value={w.currentModelId ?? ""}
                    onChange={(e) => updateWorkload(w.id, { currentModelId: e.target.value || null })}
                  >
                    <option value="" disabled>Choose your current model…</option>
                    {PROVIDERS.map((p) => (
                      <optgroup key={p.id} label={p.name}>
                        {MODELS.filter((m) => m.providerId === p.id).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.tier}) — ${m.pricing.inputUsdPer1M}/${m.pricing.outputUsdPer1M} per 1M
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`req-${w.id}`}>Requests per month<InferredBadge show={isInferred(i, "requestsPerMonth")} /></Label>
                  <Input id={`req-${w.id}`} type="number" min={1} value={w.requestsPerMonth} onChange={(e) => updateWorkload(w.id, { requestsPerMonth: Number(e.target.value) || 0 })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`in-${w.id}`}>Avg input tokens / request<InferredBadge show={isInferred(i, "avgInputTokensPerRequest")} /></Label>
                  <Input id={`in-${w.id}`} type="number" min={1} value={w.avgInputTokensPerRequest} onChange={(e) => updateWorkload(w.id, { avgInputTokensPerRequest: Number(e.target.value) || 0 })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`out-${w.id}`}>Avg output tokens / request<InferredBadge show={isInferred(i, "avgOutputTokensPerRequest")} /></Label>
                  <Input id={`out-${w.id}`} type="number" min={1} value={w.avgOutputTokensPerRequest} onChange={(e) => updateWorkload(w.id, { avgOutputTokensPerRequest: Number(e.target.value) || 0 })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`lat-${w.id}`}>Latency need<InferredBadge show={isInferred(i, "latencySensitivity")} /></Label>
                  <Select id={`lat-${w.id}`} value={w.latencySensitivity} onChange={(e) => updateWorkload(w.id, { latencySensitivity: e.target.value as Workload["latencySensitivity"] })}>
                    <option value="realtime">Real-time (must respond instantly)</option>
                    <option value="interactive">Interactive (chat/UX)</option>
                    <option value="async">Async (results can wait — Batch eligible)</option>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`qual-${w.id}`}>Minimum quality you&apos;ll accept<InferredBadge show={isInferred(i, "qualityRequirement")} /></Label>
                  <Select id={`qual-${w.id}`} value={w.qualityRequirement} onChange={(e) => updateWorkload(w.id, { qualityRequirement: e.target.value as Workload["qualityRequirement"] })}>
                    <option value="flagship-required">Flagship models only</option>
                    <option value="balanced">Flagship or mid-tier</option>
                    <option value="efficient">Any tier (incl. smallest)</option>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`hit-${w.id}`}>Cache-hit share % of input<InferredBadge show={isInferred(i, "cacheHitSharePercent")} /></Label>
                  <Input id={`hit-${w.id}`} type="number" min={0} max={100} step="0.5" value={w.cacheHitSharePercent} onChange={(e) => updateWorkload(w.id, { cacheHitSharePercent: Number(e.target.value) || 0 })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`write-${w.id}`}>Cache-write share % of input<InferredBadge show={isInferred(i, "cacheWriteSharePercent")} /></Label>
                  <Input id={`write-${w.id}`} type="number" min={0} max={100} step="0.5" value={w.cacheWriteSharePercent} onChange={(e) => updateWorkload(w.id, { cacheWriteSharePercent: Number(e.target.value) || 0 })} />
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={() => removeWorkload(w.id)} disabled={workloads.length <= 1}>
                  Remove workload
                </Button>
              </div>
            </fieldset>
          ))}

          <Button variant="outline" onClick={() => setWorkloads((prev) => [...prev, defaultWorkload()])}>
            + Add workload
          </Button>

          <div className="space-y-2 rounded-md border p-4">
            <p className="text-sm font-semibold">Optimisation levers to evaluate</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={options.applyPromptCaching} onChange={(e) => setOptions({ ...options, applyPromptCaching: e.target.checked })} />
              Prompt caching (only where the provider publishes a cached-input price, and only if it saves)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={options.applyBatchForAsync} onChange={(e) => setOptions({ ...options, applyBatchForAsync: e.target.checked })} />
              Batch processing for async workloads (provider-published 50% where available)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={options.applyCommittedCapacity} onChange={(e) => setOptions({ ...options, applyCommittedCapacity: e.target.checked })} />
              Committed-capacity scenario
            </label>
            <p className="text-xs text-muted-foreground">{COMMITTED_CAPACITY_ASSUMPTION}</p>
          </div>

          {calcError ? <p className="text-sm text-destructive" role="alert">Fix this to see results: {calcError}</p> : null}
        </CardContent>
      </Card>

      {/* ---------------- Results */}
      {result ? (
        <>
          <section aria-label="Results">
            <h2 className="mb-4 text-xl font-semibold">3 · Results — deterministic, with sources</h2>
            <ResultsPanel result={result} />
          </section>

          {/* ---------------- Save / share / email */}
          <Card>
            <CardHeader>
              <CardTitle>4 · Save, share &amp; email</CardTitle>
              <CardDescription>
                Saving re-runs the calculation on the server, redacts workload names/title, and stores the report
                (with Supabase configured). The public link shows the money and sources — never your names or email.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="space-y-2">
                  <Label htmlFor="lead-email">Email (optional — only used to send your report link)</Label>
                  <Input id="lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                </div>
                <Button onClick={handleSave} disabled={saveState === "saving"}>
                  {saveState === "saving" ? "Saving…" : "Save report"}
                </Button>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                Email me my report link (transactional email via Resend; no marketing)
              </label>
              {saveMessage ? (
                <p className={saveState === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"} role="status">
                  {saveMessage}
                </p>
              ) : null}
              {savedUrl ? (
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-muted px-2 py-1 text-sm">{savedUrl}</code>
                  <Button variant="outline" size="sm" onClick={() => void navigator.clipboard?.writeText(savedUrl)}>
                    Copy link
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}

      <footer className="text-xs text-muted-foreground">
        Prices checked 2026-12-17 against official provider pages — see docs/PRICING_SOURCES.md. Estimates only: confirm
        committed-use and regional pricing with each provider before budgeting.
      </footer>
    </div>
  );
}
