import { Clock, Database, Percent, Route, type LucideIcon } from "lucide-react";

const BENEFITS: Array<{ icon: LucideIcon; title: string; body: string; caveat: string }> = [
  {
    icon: Route,
    title: "Smarter routing & downgrades",
    body: "Many workloads run on a flagship model that a mid-tier — or another provider's equivalent-at-quality model — can serve. TokenWise finds the cheapest model that still meets the quality floor you set.",
    caveat: "You choose the floor: flagship-only, balanced, or any tier. Nothing is recommended below it.",
  },
  {
    icon: Database,
    title: "Prompt caching",
    body: "Repeated system prompts, documents and conversation history can be read from cache at a fraction of the input price instead of re-billed at full rate on every request.",
    caveat: "Only where the provider publishes a cached-input price — and only when writes don't outweigh reads at your shares.",
  },
  {
    icon: Clock,
    title: "Batch processing",
    body: "Work that can wait — summarisation queues, embeddings, offline evaluation — can run asynchronously at the provider's Batch rates (50% where published).",
    caveat: "Async workloads only, and only for providers that publish Batch pricing. Real-time work is never forced onto Batch.",
  },
  {
    icon: Percent,
    title: "Committed capacity",
    body: "Steady, predictable volume can sometimes be committed for a discount. TokenWise models this final lever so you can see its isolated effect on your estimate.",
    caveat: "The 20% figure is an explicit modelling assumption in every report — not a published provider price. Confirm real terms before budgeting.",
  },
];

export default function Benefits() {
  return (
    <section id="benefits" className="scroll-mt-20 border-b">
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-16 sm:py-20">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-bold tracking-tight">Where the savings come from</h2>
          <p className="text-muted-foreground">
            Four levers, applied in order to successive subtotals. Each one reports what it saved — or exactly why it
            could not apply to a given workload.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {BENEFITS.map((benefit) => (
            <article key={benefit.title} className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-secondary">
                <benefit.icon className="size-5" aria-hidden />
              </div>
              <h3 className="text-lg font-semibold">{benefit.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{benefit.body}</p>
              <p className="mt-3 rounded-md bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                {benefit.caveat}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
