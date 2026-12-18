import { ChevronDown } from "lucide-react";
import { PRICING_CHECKED_AT } from "@/lib/pricing/catalog";

const FAQS: Array<{ question: string; answer: string }> = [
  {
    question: "Do I need an account or an API key to get an estimate?",
    answer:
      "No. The manual form needs only the volumes and token sizes you already know (rough numbers are fine to start). An AI key is used solely by TokenWise's own optional plain-English intake feature — never by the calculator itself, and never yours.",
  },
  {
    question: "Where do the prices come from — can I check them?",
    answer: `Every model price is taken from that provider's own pricing page and stored with its source URL and the date it was checked (${PRICING_CHECKED_AT}). Reports link to the source for each recommended model, and the full audit trail — including price bands we simplified, such as OpenAI short-context rates — is in docs/PRICING_SOURCES.md in the repo. If a provider doesn't publish a price, TokenWise treats that lever as unavailable rather than guessing.`,
  },
  {
    question: "Is the 20% committed-capacity saving a real provider discount?",
    answer:
      "No — and every report says so. The 20% is an explicit modelling assumption TokenWise applies last, to the already-optimised subtotal, so you can see its isolated effect. Confirm actual committed-use pricing with the provider before budgeting.",
  },
  {
    question: "Will TokenWise recommend a worse model for a critical workload?",
    answer:
      "Only if you let it. Each workload has a quality floor — flagship-only, balanced (flagship or mid-tier), or any tier — and recommendations never go below the floor you set. Models are tiered by each provider's own family ladder (documented per model), not by invented benchmark scores.",
  },
  {
    question: "Does the AI calculate my costs?",
    answer:
      "Never. The optional AI step only turns a plain-English description into structured workload fields for you to review (estimated fields are badged, unknown fields are listed). All money maths is deterministic code over the sourced catalogue, and both the browser preview and the server recompute with the same engine.",
  },
  {
    question: "What happens if the AI intake is unavailable or its budget is spent?",
    answer:
      "TokenWise's own LLM spend is hard-capped at $5/day in the database, and intake calls are rate-limited. When AI is unavailable, capped, or returns invalid output, you simply get the manual form — it asks for exactly the same fields.",
  },
  {
    question: "Why do DeepSeek and Groq show only two models?",
    answer:
      "Because at the check date those providers publish exactly two priced models each (Groq's Llama models are priced “Contact Sales”). TokenWise won't invent a mid-tier price to fill a table — the gap is documented on the provider card and in the pricing audit.",
  },
];

export default function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 border-b">
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-16 sm:py-20">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-bold tracking-tight">Frequently asked questions</h2>
          <p className="text-muted-foreground">Straight answers about sources, assumptions, and what TokenWise will not guess.</p>
        </div>
        <div className="max-w-3xl space-y-3">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group rounded-xl border bg-card shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium marker:hidden">
                {faq.question}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
