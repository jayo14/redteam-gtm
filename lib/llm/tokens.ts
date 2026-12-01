import type { StageName } from "@/lib/schemas/telemetry";

/**
 * Token budget accounting.
 *
 * Target: < 6,500 tokens for a complete run, so a single run fits inside the
 * 8,000 TPM free-tier ceiling with headroom for one repair. These numbers are
 * enforced before a request is sent, never after.
 */

export const TOTAL_TOKEN_TARGET = 6500;

export interface StageBudget {
  /** Cap on prompt size. Inputs above this are trimmed by the caller. */
  maxInput: number;
  /** Cap on generated tokens. */
  maxOutput: number;
}

export const STAGE_BUDGETS: Record<StageName, StageBudget> = {
  // Signal extraction is the only stage that sees the raw indexed quotes.
  stage1: { maxInput: 2400, maxOutput: 850 },
  // The auditor sees a compact signal table, not the quotes again.
  stage2: { maxInput: 780, maxOutput: 900 },
  // The brief sees the thesis, tension digest and decisions only.
  stage4: { maxInput: 820, maxOutput: 740 },
};

export const MAX_RUN_TOKENS = Object.values(STAGE_BUDGETS).reduce(
  (total, budget) => total + budget.maxInput + budget.maxOutput,
  0,
);

/**
 * Deliberately conservative estimator (~3.6 chars/token) for English prose and
 * minified JSON. Slight overestimation is the safe direction: it keeps us under
 * the real provider count rather than discovering the ceiling at runtime.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.6);
}

export function fitsBudget(stage: StageName, prompt: string): boolean {
  return estimateTokens(prompt) <= STAGE_BUDGETS[stage].maxInput;
}

/**
 * Trims a list of items until the assembled prompt fits the stage budget.
 * Returns the kept items and how many were dropped, so the caller can be
 * honest about truncation in the UI.
 */
export function trimToBudget<T>(
  items: T[],
  render: (items: T[]) => string,
  stage: StageName,
): { items: T[]; dropped: number } {
  const budget = STAGE_BUDGETS[stage].maxInput;
  let kept = [...items];
  let dropped = 0;

  while (kept.length > 1 && estimateTokens(render(kept)) > budget) {
    kept = kept.slice(0, kept.length - 1);
    dropped += 1;
  }

  return { items: kept, dropped };
}
