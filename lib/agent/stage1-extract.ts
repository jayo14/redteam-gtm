import { trimToBudget } from "@/lib/llm/tokens";
import type { RouteOptions } from "@/lib/providers/router";
import type { QuoteIndex } from "@/lib/schemas/quotes";
import { Stage1ResultSchema, type Stage1Result } from "@/lib/schemas/signals";
import { allowedIdHint, verifyStage1, type Verification } from "./citations";
import { STAGE1_SYSTEM, buildStage1User } from "./prompts";
import { runStructuredStage, StageError, type StageRun } from "./run-stage";

/**
 * Stage 1 — Evidence & Signal Extractor.
 * The only stage that sees raw quotes, so it owns the input budget check.
 */
export async function runStage1(
  thesis: string,
  index: QuoteIndex,
  route?: RouteOptions,
): Promise<StageRun<Stage1Result> & { ungrounded: Verification<Stage1Result>["ungrounded"]; droppedQuotes: number }> {
  const allowed = new Set(index.quotes.map((q) => q.id));
  const { items: quotes, dropped } = trimToBudget(
    index.quotes,
    (batch) => buildStage1User(thesis, batch),
    "stage1",
  );

  let verified: Verification<Stage1Result> | undefined;

  const run = await runStructuredStage<Stage1Result>({
    stage: "stage1",
    role: "fast",
    system: STAGE1_SYSTEM,
    user: buildStage1User(thesis, quotes),
    schema: Stage1ResultSchema,
    route,
    postProcess: (value) => {
      const result = verifyStage1(value as Stage1Result, allowed);
      if (result.ungrounded.length > 0) {
        throw new StageError(
          "stage1",
          `These quote IDs do not exist: ${result.ungrounded
            .map((u) => u.quoteId)
            .join(", ")}. Valid IDs: ${allowedIdHint(allowed)}.`,
        );
      }
      if (result.value.signals.length === 0) {
        throw new StageError(
          "stage1",
          "No signals survived validation. Classify every quote you include.",
        );
      }
      verified = result;
    },
  });

  if (!verified) throw new StageError("stage1", "Validation did not complete.");

  return {
    ...run,
    data: verified.value,
    ungrounded: verified.ungrounded,
    droppedQuotes: dropped,
  };
}
