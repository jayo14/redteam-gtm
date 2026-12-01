import { describe, expect, it } from "vitest";
import { SAMPLE_DATASETS } from "@/data/samples";
import { indexDiscoveryNotes, MAX_WORDS } from "@/lib/agent/stage0-index";
import {
  deterministicStage1,
  deterministicStage2,
} from "@/lib/agent/fallback-engine";
import { runStage1 } from "@/lib/agent/stage1-extract";
import { buildStage1User } from "@/lib/agent/prompts";
import { estimateTokens, STAGE_BUDGETS } from "@/lib/llm/tokens";
import { Stage2ResultSchema } from "@/lib/schemas/tensions";

describe.each(SAMPLE_DATASETS)("sample dataset: $title", (sample) => {
  const { index } = indexDiscoveryNotes(sample.notes);

  it("fits inside the deterministic word cap without truncation", () => {
    expect(sample.wordCount).toBeLessThanOrEqual(MAX_WORDS);
    expect(index.droppedCount).toBe(0);
    expect(index.quotes.length).toBeGreaterThan(10);
  });

  it("fits the stage 1 token budget", () => {
    const prompt = buildStage1User(
      sample.thesis,
      index.quotes,
    );
    expect(estimateTokens(prompt)).toBeLessThanOrEqual(
      STAGE_BUDGETS.stage1.maxInput,
    );
  });

  it("has a thesis long enough to be accepted by the API", () => {
    expect(sample.thesis.trim().length).toBeGreaterThanOrEqual(20);
    expect(sample.notes.trim().length).toBeGreaterThanOrEqual(80);
  });

  it("exercises all four signal categories", () => {
    const { signals } = deterministicStage1(index);
    const categories = new Set(signals.map((s) => s.category));
    expect(categories.size).toBe(4);
  });

  it("produces three valid, grounded tensions offline", () => {
    const stage1 = deterministicStage1(index);
    const stage2 = deterministicStage2(sample.thesis, index, stage1);
    expect(Stage2ResultSchema.safeParse(stage2).success).toBe(true);
    expect(stage2.biasAlerts.length).toBeGreaterThan(0);
  });

  it("keeps quotes readable once indexed", async () => {
    for (const quote of index.quotes) {
      expect(quote.text.length).toBeGreaterThan(10);
      expect(quote.text).not.toContain("\n");
    }
  });
});

describe("stage 1 runner", () => {
  it("falls back to nothing usable when no provider is configured", async () => {
    const sample = SAMPLE_DATASETS[0];
    const { index } = indexDiscoveryNotes(sample.notes);

    await expect(
      runStage1(sample.thesis, index, { providers: [] }),
    ).rejects.toThrow(/All providers unavailable/);
  });
});
