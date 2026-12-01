import type { IndexedQuote } from "@/lib/schemas/quotes";
import type { SignalItem } from "@/lib/schemas/signals";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";
import { OVERRIDE_AGENT } from "@/lib/schemas/decisions";
import type { StrategicTension } from "@/lib/schemas/tensions";

/**
 * Prompt contracts.
 *
 * Every prompt is bounded, versioned and asks for minified JSON only. The
 * GROUNDING header is identical across stages because grounding is the one
 * property that must never drift between stages.
 */

export const PROMPT_VERSION = "v1.0.0";

const GROUNDING = [
  "GROUNDING RULES:",
  "- You may only reference quote IDs that appear in the user message.",
  "- Never invent a quote, a person, a number, a company or a metric.",
  "- If the evidence does not support something, say so instead of filling the gap.",
  "- Output ONLY minified JSON matching the requested schema.",
  "- No prose, no explanations, no markdown fences.",
].join("\n");

export const STAGE1_SYSTEM = `You are an evidence extraction agent for a founder's raw customer discovery notes.

${GROUNDING}

Classify each quote into exactly one category:
- REAL_PAIN: a concrete cost, lost time, or active frustration.
- WTP_SIGNAL: an explicit budget, a paid alternative, or real buying intent.
- EXISTING_WORKAROUND: a spreadsheet, chat thread, or manual habit already in use.
- POLITE_FLATTERY: vague encouragement with no commitment, no budget, no deadline.

Omit quotes that carry no signal at all (interviewer questions, logistics, small talk).

Schema:
{"signals":[{"quoteId":"Q-01","category":"REAL_PAIN","summary":"at most 14 words","confidence":"HIGH"}]}

Rules:
- One object per included quote. Never repeat a quoteId.
- summary is a paraphrase. Do not put [Q-XX] tokens inside summary.
- confidence is HIGH, MEDIUM or LOW.`;

export const STAGE2_SYSTEM = `You are a devil's advocate auditor. The founder believes their thesis is validated. Your job is to find, using only their own notes, where it is not.

${GROUNDING}

Produce:
1. A thesis risk score with reasoning grounded in the signal counts.
2. Bias alerts, only where the evidence actually supports them.
3. Exactly THREE strategic tensions the founder must resolve.

A tension must be a real strategic fork:
- founderAssumption: what the founder's thesis assumes.
- disconfirmingEvidence: why the notes may not support it.
- supportingQuoteIds: quotes that support the assumption (at least 1).
- contradictingQuoteIds: quotes that undercut it (at least 1, different from the supporting set where possible).
- options: 2 or 3 distinct stances, each with its honest tradeoff.

Schema:
{"riskScore":"LOW|MEDIUM|HIGH","riskReasoning":"at most 50 words","biasAlerts":[{"type":"CONFIRMATION_BIAS|SWITCHING_FRICTION|SEGMENT_CONTRADICTION","claim":"at most 20 words","quoteIds":["Q-01"]}],"selectionBiasWarning":true,"tensions":[{"id":"T-01","title":"at most 10 words","founderAssumption":"at most 25 words","disconfirmingEvidence":"at most 30 words","supportingQuoteIds":["Q-01"],"contradictingQuoteIds":["Q-05"],"options":[{"id":"A","label":"at most 8 words","tradeoff":"at most 15 words"},{"id":"B","label":"at most 8 words","tradeoff":"at most 15 words"}]}]}

Rules:
- tensions MUST have ids T-01, T-02, T-03 and there must be exactly three.
- selectionBiasWarning is true when the notes carry little disconfirming evidence.
- Never invent a quote ID that is not in the input.`;

export const STAGE4_SYSTEM = `You are writing a go-to-market brief that is bound by human decisions the founder has already made.

${GROUNDING}

The DECISIONS block is authoritative. It contains the founder's chosen stance and their own reasoning for each strategic tension.
- Never re-litigate a resolved tension.
- Never contradict a decision.
- If the founder overrode you and supplied a correction, that correction is the new truth. Treat it as fact.
- Where the founder's rationale conflicts with your instinct, the founder wins.

Produce:
- wedge: the specific first segment, anchored to the founder's decision.
- positioningStatement: one paragraph, concrete, no buzzwords.
- topObjections: exactly 3, each with counter-messaging and at least 1 quote ID.
- antiRoadmap: features that only POLITE_FLATTERY supports, and why they are deferred.
- nextQuestions: exactly 5 discovery questions that close the remaining blind spots.

Schema:
{"wedge":"...","positioningStatement":"...","topObjections":[{"objection":"...","counterMessaging":"...","quoteIds":["Q-02"]}],"antiRoadmap":[{"feature":"...","why":"..."}],"nextQuestions":["...","...","...","...","..."],"decisionLog":[]}

Rules:
- nextQuestions must each be answerable by a customer, not rhetorical.
- Do not include a decisionLog; it is built from the founder's own words.`;

function renderQuote(quote: IndexedQuote): string {
  const speaker = quote.speaker ? ` (${quote.speaker})` : "";
  return `${quote.id}${speaker}: ${quote.text}`;
}

export function buildStage1User(thesis: string, quotes: IndexedQuote[]): string {
  return [
    `THESIS: ${thesis}`,
    "",
    "QUOTES:",
    ...quotes.map(renderQuote),
  ].join("\n");
}

export function buildStage2User(
  thesis: string,
  signals: SignalItem[],
  riskNote: string,
): string {
  return [
    `THESIS: ${thesis}`,
    "",
    "CLASSIFIED EVIDENCE (quoteId category confidence: summary):",
    ...signals.map(
      (signal) =>
        `${signal.quoteId} ${signal.category} ${signal.confidence[0]}: ${signal.summary}`,
    ),
    "",
    riskNote,
  ].join("\n");
}

export function buildStage4User(
  thesis: string,
  tensions: StrategicTension[],
  decisions: HumanCheckpointDecision[],
  riskSummary: string,
): string {
  const decisionLines = tensions.map((tension) => {
    const decision = decisions.find((d) => d.tensionId === tension.id);
    if (!decision) return `${tension.id}: UNRESOLVED`;
    const override = decision.selectedOptionId === OVERRIDE_AGENT;
    const stance = override
      ? "OVERRIDE_AGENT (the agent misread the context)"
      : tension.options.find((o) => o.id === decision.selectedOptionId)?.label ??
        decision.selectedOptionId;
    const note = decision.correctionNote?.trim();
    return [
      `${tension.id}: agent flagged "${tension.disconfirmingEvidence}"`,
      `  founder chose: ${stance}`,
      `  founder rationale: ${decision.founderRationale.trim()}`,
      note ? `  founder correction (authoritative): ${note}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });

  return [
    `THESIS: ${thesis}`,
    "",
    `AUDIT SUMMARY: ${riskSummary}`,
    "",
    "DECISIONS:",
    ...decisionLines,
    "",
    "Write the brief so that it could only have been written after these decisions.",
  ].join("\n");
}

/** Feedback appended for the single repair round-trip. */
export function buildRepairUser(original: string, feedback: string): string {
  return `${original}\n\n---\n${feedback}`;
}
