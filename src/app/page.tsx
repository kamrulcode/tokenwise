import type { Metadata } from "next";
import { Benefits, FaqSection, FinalCta, Hero, HowItWorks, ProvidersSection } from "@/components/landing";

export const metadata: Metadata = {
  title: "TokenWise — Stop Overpaying for AI APIs",
  description:
    "Analyze your LLM usage, discover smarter models, and uncover opportunities to reduce your AI spending — with prices sourced from official provider pages.",
};

export default function Home() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Benefits />
      <ProvidersSection />
      <FaqSection />
      <FinalCta />
    </>
  );
}
