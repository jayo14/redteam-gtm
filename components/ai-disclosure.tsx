"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Live AI disclosure. Required by the challenge's responsible-AI criterion, and
 * genuinely useful: a founder should know where their notes go before pasting.
 */
export function AiDisclosure() {
  const [open, setOpen] = useState(false);

  return (
    <div className="w-full max-w-sm">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 text-left font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)] transition-colors hover:text-[color:var(--color-ink)]"
      >
        <Info size={11} />
        ai disclosure
        <span className="ml-auto">{open ? "−" : "+"}</span>
      </button>

      <div
        className={cn(
          "mt-2 space-y-1.5 border-l-2 border-[color:var(--color-rule-strong)] pl-3 text-[11px] leading-relaxed text-[color:var(--color-ink-soft)]",
          open ? "block" : "hidden",
        )}
      >
        <p>
          Runtime models: free tiers of <strong>Groq</strong> (extraction),{" "}
          <strong>Google AI Studio</strong> and <strong>OpenRouter</strong>{" "}
          (audit and brief), with a deterministic rule-based engine as the final
          fallback. No paid API, no credit card, $0.00 per run.
        </p>
        <p>
          Prompts sent to a free tier may be retained by that provider for
          product improvement. Do not paste un-anonymized customer data — the
          input step scans for identifiers first.
        </p>
        <p>
          Built with AI coding assistance, disclosed in full on the Devpost
          submission. Synthetic datasets only.
        </p>
      </div>
    </div>
  );
}
