import { Coins } from "lucide-react";
import { PRICING_CHECKED_AT } from "@/lib/pricing/catalog";

/**
 * Global footer (rendered by the root layout on every page).
 * A Server Component — no interactivity, so no `"use client"` needed.
 * The pricing check date comes from the catalogue constant so it can never
 * drift from the date stored next to the prices themselves.
 */
export default function Footer() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Coins className="size-4" aria-hidden />
          TokenWise
          <span className="font-normal text-muted-foreground">— LLM cost optimiser</span>
        </div>
        <p className="max-w-xl text-xs">
          Prices checked {PRICING_CHECKED_AT} against official provider pages (see docs/PRICING_SOURCES.md in the repo).
          Estimates only — confirm committed-use and regional pricing with each provider before budgeting.
        </p>
        <p className="text-xs">© {new Date().getFullYear()} TokenWise</p>
      </div>
    </footer>
  );
}
