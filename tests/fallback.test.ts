import { describe, expect, it } from "vitest";
import {
  buildDecisionLog,
  classifyQuote,
  deterministicStage1,
  deterministicStage2,
  deterministicStage4,
} from "@/lib/agent/fallback-engine";
import { indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { Stage1ResultSchema } from "@/lib/schemas/signals";
import { Stage2ResultSchema } from "@/lib/schemas/tensions";
import { Stage4ResultSchema } from "@/lib/schemas/brief";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";

const THESIS =
  "We are building an attendance tracker for university students who run tutorials.";

const NOTES = `Amara: We use one Google Sheet. Two TAs update it by hand after every session.
Amara: Last term we paid 12 dollars a month per class for a check-in tool.
Tunde: It breaks every time the class list changes, so we redo the whole thing.
Priya: Honestly the manual reconciliation wastes about three hours every week.
Sam: Sounds cool, let me know when it ships.
Kemi: We just use a WhatsApp group and copy paste the names into Excel.
Sam: I would probably use it if it existed.
Ngozi: The teacher asked for a report and we could not produce it in time.`;

const { index } = indexDiscoveryNotes(NOTES);

describe("classifyQuote", () => {
  it("detects willingness to pay", () => {
    expect(classifyQuote(index.quotes.find((q) => q.text.includes("12 dollars"))!.text).category).toBe(
      "WTP_SIGNAL",
    );
  });

  it("detects an existing workaround", () => {
    expect(
      classifyQuote(index.quotes.find((q) => q.text.includes("Google Sheet"))!.text).category,
    ).toBe("EXISTING_WORKAROUND");
  });

  it("detects polite flattery", () => {
    expect(classifyQuote("Sounds cool, let me know when it ships").category).toBe(
      "POLITE_FLATTERY",
    );
  });

  it("detects concrete pain", () => {
    expect(
      classifyQuote("the manual reconciliation wastes about three hours every week").category,
    ).toBe("REAL_PAIN");
  });
});

describe("deterministicStage1", () => {
  it("produces schema-valid signals citing real quote ids", () => {
    const result = deterministicStage1(index);
    expect(Stage1ResultSchema.safeParse(result).success).toBe(true);

    const known = new Set(index.quotes.map((q) => q.id));
    for (const signal of result.signals) {
      expect(known.has(signal.quoteId)).toBe(true);
    }
  });

  it("finds all four signal categories in a mixed sample", () => {
    const categories = new Set(deterministicStage1(index).signals.map((s) => s.category));
    expect(categories).toEqual(
      new Set(["REAL_PAIN", "WTP_SIGNAL", "EXISTING_WORKAROUND", "POLITE_FLATTERY"]),
    );
  });
});

describe("deterministicStage2", () => {
  const stage1 = deterministicStage1(index);
  const result = deterministicStage2(THESIS, index, stage1);

  it("produces exactly three schema-valid tensions", () => {
    expect(Stage2ResultSchema.safeParse(result).success).toBe(true);
    expect(result.tensions).toHaveLength(3);
    expect(result.tensions.map((t) => t.id)).toEqual(["T-01", "T-02", "T-03"]);
  });

  it("only cites quotes that exist", () => {
    const known = new Set(index.quotes.map((q) => q.id));
    for (const tension of result.tensions) {
      for (const id of [...tension.supportingQuoteIds, ...tension.contradictingQuoteIds]) {
        expect(known.has(id)).toBe(true);
      }
    }
  });

  it("offers at least two stances per tension", () => {
    for (const tension of result.tensions) {
      expect(tension.options.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("raises a confirmation-bias alert when flattery lacks payment evidence", () => {
    const flatteryOnly = indexDiscoveryNotes(
      "Sam: Sounds cool, let me know when it ships.\nSam: I would probably use it.",
    ).index;
    const audit = deterministicStage2(THESIS, flatteryOnly, deterministicStage1(flatteryOnly));
    expect(audit.riskScore).toBe("HIGH");
    expect(audit.biasAlerts.some((a) => a.type === "CONFIRMATION_BIAS")).toBe(true);
    expect(audit.selectionBiasWarning).toBe(true);
  });

  it("stays schema-valid on a single-quote input", () => {
    const tiny = indexDiscoveryNotes("Only: this is a single line of notes about sheets.").index;
    const audit = deterministicStage2(THESIS, tiny, deterministicStage1(tiny));
    expect(Stage2ResultSchema.safeParse(audit).success).toBe(true);
  });
});

describe("deterministicStage4", () => {
  const stage1 = deterministicStage1(index);
  const stage2 = deterministicStage2(THESIS, index, stage1);
  const decisions: HumanCheckpointDecision[] = stage2.tensions.map((tension, i) => ({
    tensionId: tension.id,
    selectedOptionId: tension.options[i === 2 ? 1 : 0].id,
    founderRationale: "Because the payment quotes came from the same cohort we can reach.",
    disagreedWithAgent: false,
  }));

  const brief = deterministicStage4(THESIS, index, stage1, stage2.tensions, decisions);

  it("produces a schema-valid brief bound to the decisions", () => {
    expect(Stage4ResultSchema.safeParse(brief).success).toBe(true);
    expect(brief.topObjections).toHaveLength(3);
    expect(brief.nextQuestions).toHaveLength(5);
  });

  it("anchors the wedge to the founder's chosen stance", () => {
    expect(brief.wedge).toContain(stage2.tensions[0].options[0].label.toLowerCase());
  });

  it("records the founder's rationale verbatim", () => {
    expect(brief.decisionLog).toHaveLength(3);
    for (const entry of brief.decisionLog) {
      expect(entry.rationale).toBe(decisions[0].founderRationale);
    }
  });

  it("every objection cites a real quote", () => {
    const known = new Set(index.quotes.map((q) => q.id));
    for (const objection of brief.topObjections) {
      expect(objection.quoteIds.length).toBeGreaterThan(0);
      expect(known.has(objection.quoteIds[0])).toBe(true);
    }
  });
});

describe("buildDecisionLog", () => {
  it("shows what the agent flagged next to what the human decided", () => {
    const tensions = deterministicStage2(
      THESIS,
      index,
      deterministicStage1(index),
    ).tensions;
    const log = buildDecisionLog(tensions, [
      {
        tensionId: "T-01",
        selectedOptionId: "OVERRIDE_AGENT",
        founderRationale: "That quote was about a different cohort entirely.",
        disagreedWithAgent: true,
        correctionNote: "Cohort mismatch.",
      },
    ]);

    expect(log[0].humanDecided).toBe("Overrode the agent");
    expect(log[1].humanDecided).toBe("Unresolved");
    expect(log[0].agentFlagged.length).toBeGreaterThan(0);
  });
});
