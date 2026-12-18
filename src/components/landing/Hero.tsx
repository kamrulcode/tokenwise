import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import DashboardPreview from "./DashboardPreview";
import { PRICING_CHECKED_AT } from "@/lib/pricing/catalog";

const ASSURANCES = [
  "No account needed for a manual estimate",
  "Every price linked to its official provider page",
  "The 20% committed-capacity figure is labelled as an assumption",
] as const;

export default function Hero() {
  return (
    <section className="border-b">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-14 sm:py-20 lg:grid-cols-2">
        <div className="space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden />
            Deterministic estimates · prices checked against official pages on {PRICING_CHECKED_AT}
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Stop Overpaying for AI APIs.</h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Analyze your LLM usage, discover smarter models, and uncover opportunities to reduce your AI spending.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/calculator"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Analyze My AI Costs
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href="#how-it-works"
              className="inline-flex h-11 items-center rounded-md border border-input bg-background px-6 text-sm font-medium transition-colors hover:bg-accent"
            >
              How It Works
            </Link>
          </div>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {ASSURANCES.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <DashboardPreview />
      </div>
    </section>
  );
}
