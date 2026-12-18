import { MODELS, PRICING_CHECKED_AT, PROVIDERS } from "@/lib/pricing/catalog";

/**
 * Supported providers, rendered straight from the catalogue so this section
 * can never drift from the prices the engine actually uses. Model counts
 * and names below are computed from `MODELS`, not hand-typed marketing copy.
 */
export default function ProvidersSection() {
  return (
    <section id="providers" className="scroll-mt-20 border-b">
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-16 sm:py-20">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-bold tracking-tight">Supported AI providers</h2>
          <p className="text-muted-foreground">
            Six provider groups in the catalogue, priced from each provider&apos;s own pricing page (checked{" "}
            {PRICING_CHECKED_AT}). Where a provider publishes fewer priced models than the three tiers, we say so
            instead of inventing one.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PROVIDERS.map((provider) => {
            const models = MODELS.filter((m) => m.providerId === provider.id);
            return (
              <article key={provider.id} className="flex flex-col rounded-xl border bg-card p-6 shadow-sm">
                <h3 className="text-lg font-semibold">{provider.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {models.length} priced model{models.length === 1 ? "" : "s"} in TokenWise
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  {models.map((model) => (
                    <li key={model.id} className="flex items-baseline justify-between gap-2">
                      <span>{model.name}</span>
                      <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {model.tier}
                      </span>
                    </li>
                  ))}
                </ul>
                {provider.catalogueNote ? (
                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{provider.catalogueNote}</p>
                ) : null}
                <a
                  href={provider.pricingSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 text-sm font-medium underline underline-offset-4 hover:text-primary"
                >
                  Official pricing
                </a>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
