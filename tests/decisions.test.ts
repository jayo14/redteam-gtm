import { describe, expect, it } from "vitest";
import {
  MIN_RATIONALE_CHARS,
  OVERRIDE_AGENT,
  checkpointProgress,
  validateCheckpoint,
  type HumanCheckpointDecision,
} from "@/lib/schemas/decisions";
import type { StrategicTension } from "@/lib/schemas/tensions";

const tensions: StrategicTension[] = ["T-01", "T-02", "T-03"].map((id, i) => ({
  id,
  title: `Tension ${i + 1}`,
  founderAssumption: "Students will pay for attendance tracking.",
  disconfirmingEvidence: "Two interviews say the sheet already works.",
  supportingQuoteIds: [`Q-0${i + 1}`],
  contradictingQuoteIds: [`Q-0${i + 5}`],
  options: [
    { id: "A", label: "Narrow to one segment", tradeoff: "Smaller market" },
    { id: "B", label: "Change pricing anchor", tradeoff: "Lower revenue" },
  ],
}));

function decision(
  tensionId: string,
  overrides: Partial<HumanCheckpointDecision> = {},
): HumanCheckpointDecision {
  return {
    tensionId,
    selectedOptionId: "A",
    founderRationale: "Because both leaders described the sheet as fine.",
    disagreedWithAgent: false,
    ...overrides,
  };
}

const allThree = () => tensions.map((t) => decision(t.id));

describe("validateCheckpoint", () => {
  it("accepts three resolved tensions", () => {
    const result = validateCheckpoint({ decisions: allThree() }, tensions);
    expect(result.ok).toBe(true);
  });

  it("rejects a rationale one character under the minimum", () => {
    const short = "x".repeat(MIN_RATIONALE_CHARS - 1);
    const decisions = [
      decision("T-01", { founderRationale: short }),
      ...allThree().slice(1),
    ];

    const result = validateCheckpoint({ decisions }, tensions);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toContainEqual(
      expect.objectContaining({ tensionId: "T-01", field: "founderRationale" }),
    );
  });

  it("accepts a rationale exactly at the minimum", () => {
    const exact = "x".repeat(MIN_RATIONALE_CHARS);
    const decisions = [
      decision("T-01", { founderRationale: exact }),
      ...allThree().slice(1),
    ];
    expect(validateCheckpoint({ decisions }, tensions).ok).toBe(true);
  });

  it("ignores whitespace padding when counting characters", () => {
    const padded = `${" ".repeat(40)}${"x".repeat(5)}`;
    const decisions = [
      decision("T-01", { founderRationale: padded }),
      ...allThree().slice(1),
    ];
    expect(validateCheckpoint({ decisions }, tensions).ok).toBe(false);
  });

  it("rejects a missing tension", () => {
    const result = validateCheckpoint(
      { decisions: allThree().slice(0, 2) },
      tensions,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects an option id the tension never offered", () => {
    const decisions = [
      decision("T-01", { selectedOptionId: "Z" }),
      ...allThree().slice(1),
    ];
    const result = validateCheckpoint({ decisions }, tensions);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0].field).toBe("selectedOptionId");
  });

  it("requires an explanation when overriding the agent", () => {
    const decisions = [
      decision("T-01", { selectedOptionId: OVERRIDE_AGENT }),
      ...allThree().slice(1),
    ];
    const result = validateCheckpoint({ decisions }, tensions);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.field === "correctionNote")).toBe(true);
  });

  it("accepts an override that says what was misread", () => {
    const decisions = [
      decision("T-01", {
        selectedOptionId: OVERRIDE_AGENT,
        disagreedWithAgent: true,
        correctionNote: "That quote was about a different cohort.",
      }),
      ...allThree().slice(1),
    ];
    expect(validateCheckpoint({ decisions }, tensions).ok).toBe(true);
  });

  it("rejects a decision for a tension outside this audit", () => {
    const decisions = [...allThree(), decision("T-09")];
    const result = validateCheckpoint({ decisions }, tensions);
    expect(result.ok).toBe(false);
  });

  it("rejects a malformed payload without throwing", () => {
    expect(validateCheckpoint(null, tensions).ok).toBe(false);
    expect(validateCheckpoint({ decisions: "nope" }, tensions).ok).toBe(false);
  });
});

describe("checkpointProgress", () => {
  it("counts only fully valid tensions", () => {
    const decisions = [
      decision("T-01"),
      decision("T-02", { founderRationale: "too short" }),
    ];
    const progress = checkpointProgress(decisions, tensions);
    expect(progress.resolved).toBe(1);
    expect(progress.total).toBe(3);
    expect(progress.canProceed).toBe(false);
  });

  it("reports readiness when all three are resolved", () => {
    expect(checkpointProgress(allThree(), tensions)).toEqual({
      resolved: 3,
      total: 3,
      canProceed: true,
    });
  });
});
