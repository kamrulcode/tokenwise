import Link from "next/link";
import { ArrowRight, Calculator } from "lucide-react";

export default function FinalCta() {
  return (
    <section className="border-b">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 text-center sm:py-20">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">See what your AI usage should cost.</h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Add your workloads, set your quality floor, and get a deterministic, source-linked estimate in seconds.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/calculator"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Calculator className="size-4" aria-hidden />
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
      </div>
    </section>
  );
}
