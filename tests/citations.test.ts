import { describe, expect, it } from "vitest";
import {
  extractCitationIds,
  verifyStage1,
  verifyStage2,
  verifyStage4,
} from "@/lib/agent/citations";
import { MAX_RUN_TOKENS, STAGE_BUDGETS, TOTAL_TOKEN_TARGET, estimateTokens, trimToBudget } from "@/lib/llm/tokens";
import type { Stage1Result } from "@/lib/schemas/signals";
import type { Stage2Result } from "@/lib/schemas/tensions";
import type { Stage4Result } from "@/lib/schemas/brief";

const allowed = new Set(["Q-01", "Q-02", "Q-03"]);

describe("extractCitationIds", () => {
  it("pulls inline tokens out of prose", () => {
    expect(extractCitationIds("Students pay [Q-02] but churn [Q-03].")).toEqual([
      "Q-02",
      "Q-03",
    ]);
  });

  it("deduplicates repeated tokens", () => {
    expect(extractCitationIds("[Q-01] and again [Q-01]")).toEqual(["Q-01"]);
  });
});

describe("verifyStage1", () => {
  const result: Stage1Result = {
    signals: [
      { quoteId: "Q-01", category: "REAL_PAIN", summary: "Manual sheet", confidence: "HIGH" },
      { quoteId: "Q-99", category: "WTP_SIGNAL", summary: "Paid before", confidence: "HIGH" },
    ],
  };

  it("discards signals citing quotes that do not exist", () => {
    const verified = verifyStage1(result, allowed);
    expect(verified.value.signals).toHaveLength(1);
    expect(verified.value.signals[0].quoteId).toBe("Q-01");
  });

  it("records the fabricated id instead of hiding it", () => {
    const verified = verifyStage1(result, allowed);
    expect(verified.ungrounded).toEqual([
      { stage: "stage1", field: "signals[1].quoteId", quoteId: "Q-99" },
    ]);
    expect(verified.degradedFields).toContain("signals[1]");
  });

  it("strips invented inline citations from summaries", () => {
    const messy: Stage1Result = {
      signals: [
        {
          quoteId: "Q-01",
          category: "REAL_PAIN",
          summary: "Manual sheet work [Q-02] is slow [Q-77]",
          confidence: "MEDIUM",
        },
      ],
    };
    const verified = verifyStage1(messy, allowed);
    expect(verified.value.signals[0].summary).toBe("Manual sheet work [Q-02] is slow");
    expect(verified.ungrounded[0].quoteId).toBe("Q-77");
  });
});

describe("verifyStage2", () => {
  const base = {
    riskScore: "HIGH" as const,
    riskReasoning: "Flattery outweighs payment signals [Q-01].",
    biasAlerts: [],
    selectionBiasWarning: false,
    tensions: ["T-01", "T-02", "T-03"].map((id) => ({
      id,
      title: `Tension ${id}`,
      founderAssumption: "They will pay.",
      disconfirmingEvidence: "Only praise cited.",
      supportingQuoteIds: ["Q-01"],
      contradictingQuoteIds: ["Q-02"],
      options: [
        { id: "A", label: "Narrow", tradeoff: "Smaller market" },
        { id: "B", label: "Reprice", tradeoff: "Less revenue" },
      ],
    })),
  } satisfies Stage2Result;

  it("passes a fully grounded audit through untouched", () => {
    const verified = verifyStage2(base, allowed);
    expect(verified.ungrounded).toHaveLength(0);
    expect(verified.degradedFields).toHaveLength(0);
    expect(verified.value.tensions).toHaveLength(3);
  });

  it("flags a tension that loses all contradicting evidence", () => {
    const bad: Stage2Result = {
      ...base,
      tensions: base.tensions.map((t, i) =>
        i === 0 ? { ...t, contradictingQuoteIds: ["Q-88"] } : t,
      ),
    };
    const verified = verifyStage2(bad, allowed);
    expect(verified.value.tensions[0].contradictingQuoteIds).toEqual([]);
    expect(verified.degradedFields).toContain(
      "tensions[0].contradictingQuoteIds",
    );
  });

  it("deduplicates ids inside a citation list", () => {
    const duped: Stage2Result = {
      ...base,
      tensions: base.tensions.map((t, i) =>
        i === 0 ? { ...t, supportingQuoteIds: ["Q-01", "Q-01"] } : t,
      ),
    };
    expect(verifyStage2(duped, allowed).value.tensions[0].supportingQuoteIds).toEqual(
      ["Q-01"],
    );
  });
});

describe("verifyStage4", () => {
  const brief: Stage4Result = {
    wedge: "TAs at small colleges",
    positioningStatement: "The attendance tool that closes in 60 seconds.",
    topObjections: [
      { objection: "Sheet works", counterMessaging: "It breaks [Q-02]", quoteIds: ["Q-02"] },
      { objection: "Too expensive", counterMessaging: "Cheaper [Q-03]", quoteIds: ["Q-03"] },
      { objection: "Invented", counterMessaging: "Nothing [Q-42]", quoteIds: ["Q-42"] },
    ],
    antiRoadmap: [{ feature: "AI analytics", why: "Only flattery behind it." }],
    nextQuestions: ["a?", "b?", "c?", "d?", "e?"],
    decisionLog: [],
  };

  it("strips fabricated objection support and reports it", () => {
    const verified = verifyStage4(brief, allowed);
    expect(verified.value.topObjections[2].quoteIds).toEqual([]);
    // Both the inline token in the prose and the id array are reported.
    expect(verified.ungrounded).toHaveLength(2);
    expect(verified.ungrounded.every((u) => u.quoteId === "Q-42")).toBe(true);
    expect(verified.ungrounded).toContainEqual({
      stage: "stage4",
      field: "topObjections[2].quoteIds",
      quoteId: "Q-42",
    });
    expect(verified.degradedFields).toContain("topObjections[2].quoteIds");
  });
});

describe("token budget", () => {
  it("keeps the full pipeline under the 6,500 token target", () => {
    expect(MAX_RUN_TOKENS).toBeLessThan(TOTAL_TOKEN_TARGET);
  });

  it("estimates conservatively on repeated prose", () => {
    const text = "the founder insists students will pay monthly ".repeat(40);
    expect(estimateTokens(text)).toBeGreaterThan(text.length / 4.5);
  });

  it("trims inputs until they fit the stage budget", () => {
    const items = Array.from({ length: 200 }, (_, i) => ({
      id: `Q-${i}`,
      text: "a long quote about spreadsheet pain and manual attendance work",
    }));
    const { items: kept, dropped } = trimToBudget(
      items,
      (batch) => batch.map((i) => `${i.id}: ${i.text}`).join("\n"),
      "stage1",
    );
    expect(dropped).toBeGreaterThan(0);
    expect(kept.length + dropped).toBe(items.length);
    const rendered = kept.map((i) => `${i.id}: ${i.text}`).join("\n");
    expect(estimateTokens(rendered)).toBeLessThanOrEqual(
      STAGE_BUDGETS.stage1.maxInput,
    );
  });
});
