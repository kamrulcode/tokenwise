import { MessageSquare, PiggyBank, SlidersHorizontal, type LucideIcon } from "lucide-react";

const STEPS: Array<{ icon: LucideIcon; title: string; body: string }> = [
  {
    icon: MessageSquare,
    title: "Describe your usage",
    body: "Type a plain-English summary of a workload — volumes, token sizes, deadlines — or fill the manual form. Optional AI intake only extracts those fields into a structured draft; it never sees prices.",
  },
  {
    icon: SlidersHorizontal,
    title: "Review and edit workloads",
    body: "Check every field before trusting it: values the AI estimated are badged “inferred — please check”, unknowns are listed as missing, and you set a quality floor and latency need per workload. Your draft autosaves in your browser.",
  },
  {
    icon: PiggyBank,
    title: "Get sourced savings",
    body: "The deterministic engine prices your current setup, then applies routing/downgrade, prompt caching, Batch and committed capacity as a waterfall — each lever measured against the previous subtotal so nothing is double-counted, with a reason whenever a lever cannot apply.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-b">
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-16 sm:py-20">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-bold tracking-tight">How it works</h2>
          <p className="text-muted-foreground">
            Three steps from “we spend something on AI” to a line-by-line, source-linked estimate of what you could
            spend instead.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <article key={step.title} className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <step.icon className="size-5" aria-hidden />
              </div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
