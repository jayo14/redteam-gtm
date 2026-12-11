/**
 * Measured, not claimed.
 *
 * The Time-Saved Report is 25% of the score and "credible and measured" is the
 * wording. So the app times itself: agent compute (network round-trips) is
 * separated from human judgment (everything else between "Run the audit" and
 * the finished brief). Testers' exports then carry real numbers.
 *
 * MANUAL_BASELINE_MINUTES stays null until the team has actually run and
 * stopwatched the manual baseline. While it is null the UI shows no
 * "time saved" figure at all.
 */
export const MANUAL_BASELINE_MINUTES: number | null = null;

export interface TimeLedger {
  totalMs: number;
  agentMs: number;
  humanMs: number;
}

export function buildLedger(input: {
  startedAt: number | null;
  finishedAt: number | null;
  agentMs: number;
}): TimeLedger | null {
  if (!input.startedAt || !input.finishedAt) return null;
  const totalMs = Math.max(0, input.finishedAt - input.startedAt);
  const agentMs = Math.min(totalMs, Math.max(0, input.agentMs));
  return { totalMs, agentMs, humanMs: totalMs - agentMs };
}

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest}s`;
}

export interface ConfidenceShift {
  before: number;
  after: number;
  delta: number;
  summary: string;
}

export function confidenceShift(before: number | null, after: number | null): ConfidenceShift | null {
  if (before === null || after === null) return null;
  const delta = after - before;
  const summary =
    delta === 0
      ? `Your confidence held at ${after}/5 after seeing the evidence.`
      : `Your confidence moved from ${before}/5 to ${after}/5 after seeing the evidence.`;
  return { before, after, delta, summary };
}

export const CONFIDENCE_LABELS = ["No idea", "Doubtful", "Maybe", "Likely", "Certain"] as const;
