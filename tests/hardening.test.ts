import { beforeEach, describe, expect, it } from "vitest";
import { MAX_REQUESTS_PER_WINDOW, checkRateLimit, resetRateLimits } from "@/lib/rate-limit";
import { NoProviderAvailable, completeWithFallback } from "@/lib/providers/router";
import { ProviderError, type ProviderDescriptor } from "@/lib/providers/types";
import { deterministicStage1, deterministicStage2, deterministicStage4 } from "@/lib/agent/fallback-engine";
import { indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { SAMPLE_DATASETS } from "@/data/samples";

describe("rate limiter", () => {
  beforeEach(resetRateLimits);

  it("blocks after the window limit and recovers afterwards", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i += 1) {
      expect(checkRateLimit("a", t0 + i).ok).toBe(true);
    }
    const blocked = checkRateLimit("a", t0 + 100);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(checkRateLimit("b", t0 + 100).ok).toBe(true);
    expect(checkRateLimit("a", t0 + 61_000).ok).toBe(true);
  });
});

describe("router deadline", () => {
  it("stops walking the chain once the wall-clock budget is spent", async () => {
    let calls = 0;
    const slow: ProviderDescriptor = {
      id: "groq",
      label: "slow",
      apiKey: "k",
      models: { fast: ["a", "b", "c", "d"], reasoning: ["a", "b", "c", "d"] },
      call: async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 30));
        throw new ProviderError("groq", "server", "boom", "m");
      },
    };
    await expect(
      completeWithFallback(
        { system: "s", user: "u", role: "fast", maxOutputTokens: 10 },
        { providers: [slow], deadlineMs: 1_050 },
      ),
    ).rejects.toBeInstanceOf(NoProviderAvailable);
    expect(calls).toBeGreaterThan(0);
  });
});

describe("fallback engine honesty", () => {
  const sample = SAMPLE_DATASETS[0];
  const { index } = indexDiscoveryNotes(sample.notes);
  const s1 = deterministicStage1(index);
  const s2 = deterministicStage2(sample.thesis, index, s1);

  it("never claims payment is thin when buying intent outnumbers pain", () => {
    const wtp = s1.signals.filter((s) => s.category === "WTP_SIGNAL").length;
    const pain = s1.signals.filter((s) => s.category === "REAL_PAIN").length;
    const t1 = s2.tensions[0].disconfirmingEvidence;
    if (wtp >= pain) expect(t1).not.toMatch(/have not shown they would pay/);
  });

  it("carries the founder's override note into the brief wedge", () => {
    const decisions = s2.tensions.map((t, i) => ({
      tensionId: t.id,
      selectedOptionId: i === 0 ? "OVERRIDE_AGENT" : t.options[0].id,
      founderRationale: "Our pilot lecturers already pay for this.",
      disagreedWithAgent: i === 0,
      correctionNote: i === 0 ? "Segment is lecturers, not students." : undefined,
    }));
    const brief = deterministicStage4(sample.thesis, index, s1, s2.tensions, decisions);
    expect(brief.wedge).toContain("Segment is lecturers");
  });
});

import { classifyQuote } from "@/lib/agent/fallback-engine";
describe("negated payment", () => {
  it("does not treat 'I do not see who would pay' as willingness to pay", () => {
    expect(
      classifyQuote("For us it sounds cool, but I do not see who would pay for it.").category,
    ).not.toBe("WTP_SIGNAL");
    expect(classifyQuote("We pay 12 dollars a month for a check-in tool.").category).toBe("WTP_SIGNAL");
  });
});

import { buildLedger, confidenceShift, formatDuration } from "@/lib/ledger";
describe("ledger", () => {
  it("splits agent and human time and never exceeds the total", () => {
    const l = buildLedger({ startedAt: 1000, finishedAt: 61_000, agentMs: 9_000 })!;
    expect(l).toEqual({ totalMs: 60_000, agentMs: 9_000, humanMs: 51_000 });
    expect(buildLedger({ startedAt: 1000, finishedAt: 2000, agentMs: 99_999 })!.humanMs).toBe(0);
    expect(buildLedger({ startedAt: null, finishedAt: 2000, agentMs: 0 })).toBeNull();
  });
  it("reports confidence movement and formats durations", () => {
    expect(confidenceShift(4, 2)?.delta).toBe(-2);
    expect(confidenceShift(null, 2)).toBeNull();
    expect(formatDuration(95_000)).toBe("1 min 35s");
  });
});
