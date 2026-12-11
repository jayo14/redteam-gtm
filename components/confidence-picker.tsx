"use client";

import { CONFIDENCE_LABELS } from "@/lib/ledger";
import { cn } from "@/lib/utils";

/**
 * A 1-5 self-rating, asked twice: before the audit is revealed and again after
 * the founder has made their calls. The shift between the two is the clearest
 * measurable signal that the tool sharpened judgment instead of replacing it.
 */
export function ConfidencePicker({
  value,
  onChange,
  legend,
  hint,
}: {
  value: number | null;
  onChange: (value: number) => void;
  legend: string;
  hint?: string;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      {hint ? (
        <p className="mt-0.5 text-xs text-[color:var(--color-ink-soft)]">{hint}</p>
      ) : null}
      <div className="mt-2 grid grid-cols-5 gap-2" role="radiogroup" aria-label={legend}>
        {CONFIDENCE_LABELS.map((label, i) => {
          const n = i + 1;
          const active = value === n;
          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(n)}
              className={cn(
                "flex flex-col items-center border px-1 py-2 transition-colors",
                active
                  ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-paper)]"
                  : "border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper-raised)] hover:border-[color:var(--color-ink)]",
              )}
            >
              <span className="font-[family-name:var(--font-display)] text-xl leading-none">{n}</span>
              <span className="mt-1 font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.06em] opacity-70">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
