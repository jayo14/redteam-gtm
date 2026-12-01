import type { RouteOptions } from "@/lib/providers/router";
import type { QuoteIndex } from "@/lib/schemas/quotes";
import type { Stage1Result } from "@/lib/schemas/signals";
import { Stage2ResultSchema, type Stage2Result } from "@/lib/schemas/tensions";
import { allowedIdHint, verifyStage2, type Verification } from "./citations";
import { STAGE2_SYSTEM, buildStage2User } from "./prompts";
import { runStructuredStage, StageError, type StageRun } from "./run-stage";

/**
 * Stage 2 — Devil's Advocate & Contradiction Auditor.
 *
 * Sees a compact signal table rather than the raw notes: roughly 60% fewer
 * input tokens than Stage 1, which is what keeps the whole run inside budget.
 */
export async function runStage2(
  thesis: string,
  index: QuoteIndex,
  stage1: Stage1Result,
  route?: RouteOptions,
): Promise<StageRun<Stage2Result> & { ungrounded: Verification<Stage2Result>["ungrounded"] }> {
  const allowed = new Set(index.quotes.map((q) => q.id));
  let verified: Verification<Stage2Result> | undefined;

  const run = await runStructuredStage<Stage2Result>({
    stage: "stage2",
    role: "reasoning",
    system: STAGE2_SYSTEM,
    user: buildStage2User(
      thesis,
      stage1.signals,
      `Total quotes: ${index.quotes.length}. Build exactly three tensions.`,
    ),
    schema: Stage2ResultSchema,
    route,
    postProcess: (value) => {
      const result = verifyStage2(value as Stage2Result, allowed);
      if (result.ungrounded.length > 0) {
        throw new StageError(
          "stage2",
          `These quote IDs do not exist: ${result.ungrounded
            .map((u) => u.quoteId)
            .join(", ")}. Valid IDs: ${allowedIdHint(allowed)}.`,
        );
      }

      const ungroundedTension = result.value.tensions.find(
        (tension) =>
          tension.supportingQuoteIds.length === 0 ||
          tension.contradictingQuoteIds.length === 0,
      );
      if (ungroundedTension) {
        throw new StageError(
          "stage2",
          `Tension ${ungroundedTension.id} lost all of its evidence. Every tension needs at least one supporting and one contradicting quote from the input.`,
        );
      }

      verified = result;
    },
  });

  if (!verified) throw new StageError("stage2", "Validation did not complete.");

  return { ...run, data: verified.value, ungrounded: verified.ungrounded };
}
