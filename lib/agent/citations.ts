import type { Stage4Result } from "@/lib/schemas/brief";
import type { Stage1Result } from "@/lib/schemas/signals";
import type { UngroundedCitation } from "@/lib/schemas/signals";
import type { Stage2Result } from "@/lib/schemas/tensions";
import type { IndexedQuote, QuoteIndex } from "@/lib/schemas/quotes";

/**
 * Post-LLM citation verifier.
 *
 * Every model output is checked against the Stage 0 index. IDs that do not
 * exist are removed from the data — not quietly, but recorded — because a
 * citation that points nowhere is the exact failure mode this product exists
 * to catch in founders. We strip the claim's false support and report it.
 */

export const INLINE_CITATION_RE = /\[(Q-\d{2,3})\]/g;

export function extractCitationIds(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(INLINE_CITATION_RE)) ids.add(match[1]);
  return [...ids];
}

export interface Verification<T> {
  value: T;
  ungrounded: UngroundedCitation[];
  /** Fields that lost all of their citations and must be re-checked. */
  degradedFields: string[];
}

export function quoteMap(index: QuoteIndex): Map<string, IndexedQuote> {
  return new Map(index.quotes.map((q) => [q.id, q]));
}

class Collector {
  readonly ungrounded: UngroundedCitation[] = [];
  readonly degraded = new Set<string>();

  constructor(private readonly allowed: Set<string>) {}

  /** Strips unknown inline `[Q-XX]` tokens from prose. */
  text(value: string, stage: UngroundedCitation["stage"], field: string): string {
    const cleaned = value.replace(INLINE_CITATION_RE, (whole, id: string) => {
      if (this.allowed.has(id)) return whole;
      this.ungrounded.push({ stage, field, quoteId: id });
      return "";
    });
    // Collapse the double spaces left behind by a removed token.
    return cleaned.replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
  }

  /** Filters an id array, recording every rejected id once. */
  ids(
    values: string[],
    stage: UngroundedCitation["stage"],
    field: string,
  ): string[] {
    const kept: string[] = [];
    for (const id of values) {
      if (this.allowed.has(id)) {
        if (!kept.includes(id)) kept.push(id);
      } else {
        this.ungrounded.push({ stage, field, quoteId: id });
      }
    }
    if (kept.length === 0 && values.length > 0) this.degraded.add(field);
    return kept;
  }

  finish<T>(value: T): Verification<T> {
    return {
      value,
      ungrounded: this.ungrounded,
      degradedFields: [...this.degraded],
    };
  }
}

/**
 * Stage 1: a signal whose quote does not exist is discarded entirely. Keeping
 * it with a broken reference would defeat the purpose of the audit.
 */
export function verifyStage1(
  result: Stage1Result,
  allowed: Set<string>,
): Verification<Stage1Result> {
  const collector = new Collector(allowed);
  const signals = [];

  for (const [i, signal] of result.signals.entries()) {
    if (!allowed.has(signal.quoteId)) {
      collector.ungrounded.push({
        stage: "stage1",
        field: `signals[${i}].quoteId`,
        quoteId: signal.quoteId,
      });
      collector.degraded.add(`signals[${i}]`);
      continue;
    }
    signals.push({
      ...signal,
      summary: collector.text(signal.summary, "stage1", `signals[${i}].summary`),
    });
  }

  return collector.finish({ signals });
}

export function verifyStage2(
  result: Stage2Result,
  allowed: Set<string>,
): Verification<Stage2Result> {
  const collector = new Collector(allowed);

  const tensions = result.tensions.map((tension, i) => ({
    ...tension,
    title: collector.text(tension.title, "stage2", `tensions[${i}].title`),
    founderAssumption: collector.text(
      tension.founderAssumption,
      "stage2",
      `tensions[${i}].founderAssumption`,
    ),
    disconfirmingEvidence: collector.text(
      tension.disconfirmingEvidence,
      "stage2",
      `tensions[${i}].disconfirmingEvidence`,
    ),
    supportingQuoteIds: collector.ids(
      tension.supportingQuoteIds,
      "stage2",
      `tensions[${i}].supportingQuoteIds`,
    ),
    contradictingQuoteIds: collector.ids(
      tension.contradictingQuoteIds,
      "stage2",
      `tensions[${i}].contradictingQuoteIds`,
    ),
    options: tension.options.map((option, j) => ({
      ...option,
      label: collector.text(option.label, "stage2", `tensions[${i}].options[${j}]`),
      tradeoff: collector.text(
        option.tradeoff,
        "stage2",
        `tensions[${i}].options[${j}]`,
      ),
    })),
  }));

  const biasAlerts = result.biasAlerts.map((alert, i) => ({
    ...alert,
    claim: collector.text(alert.claim, "stage2", `biasAlerts[${i}].claim`),
    quoteIds: collector.ids(alert.quoteIds, "stage2", `biasAlerts[${i}].quoteIds`),
  }));

  return collector.finish({
    ...result,
    riskReasoning: collector.text(result.riskReasoning, "stage2", "riskReasoning"),
    tensions,
    biasAlerts,
  });
}

export function verifyStage4(
  result: Stage4Result,
  allowed: Set<string>,
): Verification<Stage4Result> {
  const collector = new Collector(allowed);

  const topObjections = result.topObjections.map((objection, i) => ({
    ...objection,
    objection: collector.text(
      objection.objection,
      "stage4",
      `topObjections[${i}].objection`,
    ),
    counterMessaging: collector.text(
      objection.counterMessaging,
      "stage4",
      `topObjections[${i}].counterMessaging`,
    ),
    quoteIds: collector.ids(
      objection.quoteIds,
      "stage4",
      `topObjections[${i}].quoteIds`,
    ),
  }));

  return collector.finish({
    ...result,
    wedge: collector.text(result.wedge, "stage4", "wedge"),
    positioningStatement: collector.text(
      result.positioningStatement,
      "stage4",
      "positioningStatement",
    ),
    antiRoadmap: result.antiRoadmap.map((item, i) => ({
      ...item,
      why: collector.text(item.why, "stage4", `antiRoadmap[${i}].why`),
    })),
    nextQuestions: result.nextQuestions.map((q, i) =>
      collector.text(q, "stage4", `nextQuestions[${i}]`),
    ),
    decisionLog: result.decisionLog.map((entry, i) => ({
      ...entry,
      rationale: collector.text(entry.rationale, "stage4", `decisionLog[${i}]`),
    })),
    topObjections,
  });
}

/** Compact `[Q-07]` token list for prompt feedback when grounding fails. */
export function allowedIdHint(allowed: Set<string>): string {
  const ids = [...allowed].sort();
  return ids.length > 12
    ? `${ids.slice(0, 12).join(", ")} …`
    : ids.join(", ");
}
