import type { RouteOptions } from "@/lib/providers/router";
import type { QuoteIndex } from "@/lib/schemas/quotes";
import type { Stage1Result } from "@/lib/schemas/signals";
import type { Stage2Result, StrategicTension } from "@/lib/schemas/tensions";
import { Stage4ResultSchema, type Stage4Result } from "@/lib/schemas/brief";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";
import { allowedIdHint, verifyStage4, type Verification } from "./citations";
import { buildDecisionLog } from "./fallback-engine";
import { STAGE4_SYSTEM, buildStage4User } from "./prompts";
import { runStructuredStage, StageError, type StageRun } from "./run-stage";

/**
 * Stage 4 — Grounded GTM Brief. Decision-bound by construction.
 *
 * The decision log is rebuilt server-side from the founder's verbatim words.
 * Whatever the model writes into that field is discarded: a model must never
 * get to paraphrase what a human decided.
 */
export async function runStage4(
  thesis: string,
  index: QuoteIndex,
  stage1: Stage1Result,
  stage2: Stage2Result,
  decisions: HumanCheckpointDecision[],
  route?: RouteOptions,
): Promise<StageRun<Stage4Result> & { ungrounded: Verification<Stage4Result>["ungrounded"] }> {
  const allowed = new Set(index.quotes.map((q) => q.id));
  const tensions: StrategicTension[] = stage2.tensions;
  let verified: Verification<Stage4Result> | undefined;

  const run = await runStructuredStage<Stage4Result>({
    stage: "stage4",
    role: "reasoning",
    system: STAGE4_SYSTEM,
    user: buildStage4User(thesis, tensions, decisions, stage2.riskReasoning),
    schema: Stage4ResultSchema,
    route,
    postProcess: (value) => {
      const result = verifyStage4(value as Stage4Result, allowed);
      if (result.ungrounded.length > 0) {
        throw new StageError(
          "stage4",
          `These quote IDs do not exist: ${result.ungrounded
            .map((u) => u.quoteId)
            .join(", ")}. Valid IDs: ${allowedIdHint(allowed)}.`,
        );
      }

      const unsupported = result.value.topObjections.find(
        (objection) => objection.quoteIds.length === 0,
      );
      if (unsupported) {
        throw new StageError(
          "stage4",
          "Each objection must cite at least one real quote from the input.",
        );
      }

      verified = result;
    },
  });

  if (!verified) throw new StageError("stage4", "Validation did not complete.");

  return {
    ...run,
    data: {
      ...verified.value,
      // Authoritative: the human's own words, not the model's summary.
      decisionLog: buildDecisionLog(tensions, decisions),
    },
    ungrounded: verified.ungrounded,
  };
}

export { buildDecisionLog };
export type { Stage1Result };
