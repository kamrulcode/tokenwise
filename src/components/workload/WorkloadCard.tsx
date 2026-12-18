"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { MODELS, PROVIDERS } from "@/lib/pricing/catalog";
import type { Workload } from "@/lib/validation/schemas";

/**
 * Editable form card for ONE workload (extracted from TokenWiseApp).
 *
 * Presentational + controlled: it receives the workload value and reports
 * changes upward via `onChange(id, patch)`. All state, persistence and
 * calculation stay in the parent (TokenWiseApp) — this component knows
 * nothing about the cost engine, storage, or APIs, which keeps it reusable
 * and trivially testable with plain props.
 */

export function InferredBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Badge variant="warning" className="ml-2 align-middle">
      inferred — please check
    </Badge>
  );
}

export interface WorkloadCardProps {
  workload: Workload;
  index: number;
  canRemove: boolean;
  onChange: (id: string, patch: Partial<Workload>) => void;
  onRemove: (id: string) => void;
  /** True when the AI intake estimated this field (parent owns the list). */
  isInferred: (workloadIndex: number, field: keyof Workload) => boolean;
}

export default function WorkloadCard({ workload: w, index: i, canRemove, onChange, onRemove, isInferred }: WorkloadCardProps) {
  const update = (patch: Partial<Workload>) => onChange(w.id, patch);

  return (
    <fieldset className="space-y-4 rounded-lg border p-4">
      <legend className="px-2 text-sm font-semibold">Workload {i + 1}</legend>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={`name-${w.id}`}>Name<InferredBadge show={isInferred(i, "name")} /></Label>
          <Input id={`name-${w.id}`} value={w.name} onChange={(e) => update({ name: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`model-${w.id}`}>Model you run today<InferredBadge show={isInferred(i, "currentModelId")} /></Label>
          <Select id={`model-${w.id}`} value={w.currentModelId ?? ""} onChange={(e) => update({ currentModelId: e.target.value || null })}>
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
          <Input id={`req-${w.id}`} type="number" min={1} value={w.requestsPerMonth} onChange={(e) => update({ requestsPerMonth: Number(e.target.value) || 0 })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`in-${w.id}`}>Avg input tokens / request<InferredBadge show={isInferred(i, "avgInputTokensPerRequest")} /></Label>
          <Input id={`in-${w.id}`} type="number" min={1} value={w.avgInputTokensPerRequest} onChange={(e) => update({ avgInputTokensPerRequest: Number(e.target.value) || 0 })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`out-${w.id}`}>Avg output tokens / request<InferredBadge show={isInferred(i, "avgOutputTokensPerRequest")} /></Label>
          <Input id={`out-${w.id}`} type="number" min={1} value={w.avgOutputTokensPerRequest} onChange={(e) => update({ avgOutputTokensPerRequest: Number(e.target.value) || 0 })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`lat-${w.id}`}>Latency need<InferredBadge show={isInferred(i, "latencySensitivity")} /></Label>
          <Select id={`lat-${w.id}`} value={w.latencySensitivity} onChange={(e) => update({ latencySensitivity: e.target.value as Workload["latencySensitivity"] })}>
            <option value="realtime">Real-time (must respond instantly)</option>
            <option value="interactive">Interactive (chat/UX)</option>
            <option value="async">Async (results can wait — Batch eligible)</option>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`qual-${w.id}`}>Minimum quality you&apos;ll accept<InferredBadge show={isInferred(i, "qualityRequirement")} /></Label>
          <Select id={`qual-${w.id}`} value={w.qualityRequirement} onChange={(e) => update({ qualityRequirement: e.target.value as Workload["qualityRequirement"] })}>
            <option value="flagship-required">Flagship models only</option>
            <option value="balanced">Flagship or mid-tier</option>
            <option value="efficient">Any tier (incl. smallest)</option>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`hit-${w.id}`}>Cache-hit share % of input<InferredBadge show={isInferred(i, "cacheHitSharePercent")} /></Label>
          <Input id={`hit-${w.id}`} type="number" min={0} max={100} step="0.5" value={w.cacheHitSharePercent} onChange={(e) => update({ cacheHitSharePercent: Number(e.target.value) || 0 })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`write-${w.id}`}>Cache-write share % of input<InferredBadge show={isInferred(i, "cacheWriteSharePercent")} /></Label>
          <Input id={`write-${w.id}`} type="number" min={0} max={100} step="0.5" value={w.cacheWriteSharePercent} onChange={(e) => update({ cacheWriteSharePercent: Number(e.target.value) || 0 })} />
        </div>
      </div>
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => onRemove(w.id)} disabled={!canRemove}>
          Remove workload
        </Button>
      </div>
    </fieldset>
  );
}
