"use client";

import { useState } from "react";
import Link from "next/link";
import { Calculator, Coins, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Global navigation bar (rendered by the root layout on every page).
 *
 * Responsive pattern: on `md:` screens and up the links sit in a row; below
 * that they collapse behind a hamburger button that toggles a dropdown panel
 * (`useState`, no extra library). Section links anchor to the landing page;
 * the calculator itself lives at /calculator (also the primary CTA target).
 */
const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#providers", label: "Providers" },
  { href: "/#faq", label: "FAQ" },
] as const;

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4" aria-label="Main">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" onClick={() => setOpen(false)}>
          <Coins className="size-5" aria-hidden />
          TokenWise
          <span className="hidden rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground sm:inline-block">
            LLM cost optimiser
          </span>
        </Link>

        {/* Desktop links */}
        <div className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              {link.label}
            </Link>
          ))}
          <Link
            href="/calculator"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Calculator className="size-4" aria-hidden />
            Analyze My AI Costs
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-md border md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </nav>

      {/* Mobile panel */}
      <div id="mobile-nav-menu" className={cn("border-t md:hidden", open ? "block" : "hidden")}>
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-3">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/calculator"
            className="mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            onClick={() => setOpen(false)}
          >
            <Calculator className="size-4" aria-hidden />
            Analyze My AI Costs
          </Link>
        </div>
      </div>
    </header>
  );
}
