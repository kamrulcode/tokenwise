import type { Metadata } from "next";
import TokenWiseApp from "@/components/TokenWiseApp";

export const metadata: Metadata = {
  title: "Calculator — TokenWise",
  description:
    "Enter your LLM workloads (or describe them in plain English) and get a deterministic, source-linked cost estimate across OpenAI, Anthropic, Google, Mistral, DeepSeek and Groq.",
};

export default function CalculatorPage() {
  return <TokenWiseApp />;
}
