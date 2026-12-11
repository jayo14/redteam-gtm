"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSample } from "@/data/samples";
import type { AuditResponse, BriefResponse, ApiError } from "@/lib/schemas/api";
import {
  checkpointProgress,
  type HumanCheckpointDecision,
} from "@/lib/schemas/decisions";
import { AiDisclosure } from "@/components/ai-disclosure";
import { CitationDrawer } from "@/components/citation-drawer";
import { TelemetryHud } from "@/components/telemetry-hud";
import {
  cacheKey,
  normalizeForHash,
  readClientCache,
  writeClientCache,
} from "@/lib/cache";
import type { RunTelemetry } from "@/lib/schemas/telemetry";
import { StepAudit } from "@/components/steps/step-audit";
import { StepBrief } from "@/components/steps/step-brief";
import { StepCheckpoint } from "@/components/steps/step-checkpoint";
import { StepInput } from "@/components/steps/step-input";
import { StepperRail, type StepId } from "@/components/stepper-rail";
import { Wordmark } from "@/components/brand/logo";
import { buildLedger } from "@/lib/ledger";

const STEP_GUIDE: Record<StepId, string> = {
  1: "Start here. Pick a sample or paste your notes, tell us how sure you are, then run the audit.",
  2: "Read the verdict, then open the quotes behind the three calls you must make.",
  3: "Your turn. The brief is locked until you decide all three, in your own words.",
  4: "Done. Check each claim against its quote, then export the brief.",
};

/**
 * Replays a cached response as a genuine 0-token run: no calls, no tokens,
 * cache flagged. Faking the numbers would be the opposite of the point.
 */
function markCached<T extends { telemetry: RunTelemetry }>(payload: T): T {
  return {
    ...payload,
    telemetry: {
      ...payload.telemetry,
      callsCount: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: true,
      stages: payload.telemetry.stages.map((stage) => ({
        ...stage,
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        cacheHit: true,
      })),
    },
  };
}

/**
 * The whole product is one page and one state machine. A judge can never land
 * on a broken deep link, and the hard gate is enforced here as well as on the
 * server.
 */
export function RedteamApp() {
  const [step, setStep] = useState<StepId>(1);
  const [thesis, setThesis] = useState("");
  const [notes, setNotes] = useState("");
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [brief, setBrief] = useState<BriefResponse | null>(null);
  const [decisions, setDecisions] = useState<
    Record<string, HumanCheckpointDecision>
  >({});
  const [busy, setBusy] = useState<"audit" | "brief" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<RunTelemetry | null>(null);
  const [confidenceBefore, setConfidenceBefore] = useState<number | null>(null);
  const [confidenceAfter, setConfidenceAfter] = useState<number | null>(null);
  const [agentMs, setAgentMs] = useState(0);

  // Each step is a new screen: always start it at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const decisionList = useMemo(
    () => Object.values(decisions),
    [decisions],
  );

  const progress = useMemo(
    () =>
      audit
        ? checkpointProgress(decisionList, audit.stage2.tensions)
        : { resolved: 0, total: 3, canProceed: false },
    [audit, decisionList],
  );

  const completed = useMemo<StepId[]>(() => {
    const done: StepId[] = [];
    if (audit) done.push(1, 2);
    if (progress.canProceed) done.push(3);
    if (brief) done.push(4);
    return done;
  }, [audit, brief, progress.canProceed]);

  const applySample = useCallback((id: string) => {
    const sample = getSample(id);
    if (!sample) return;
    setSampleId(id);
    setThesis(sample.thesis);
    setNotes(sample.notes);
    setError(null);
  }, []);

  const runAudit = useCallback(async () => {
    setBusy("audit");
    setError(null);
    setBrief(null);
    setDecisions({});
    setTelemetry(null);
    setStartedAt(Date.now());
    setFinishedAt(null);
    setAgentMs(0);
    setConfidenceAfter(null);
    const requestedAt = Date.now();

    const key = await cacheKey("audit", thesis, normalizeForHash(notes));
    const cached = readClientCache<AuditResponse>(key);
    if (cached) {
      // A repeat run on the same inputs costs nothing and is instant.
      const replay = markCached(cached.value);
      setAudit(replay);
      setTelemetry(replay.telemetry);
      setBusy(null);
      setStep(2);
      return;
    }

    try {
      const response = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thesis, notes }),
      });

      const payload = (await response.json()) as AuditResponse | ApiError;

      if (!response.ok) {
        const failure = payload as ApiError;
        setError(
          failure.fieldErrors?.length
            ? failure.fieldErrors.map((e) => e.message).join(" ")
            : (failure.error ?? "The audit failed."),
        );
        return;
      }

      const fresh = payload as AuditResponse;
      setAgentMs(Date.now() - requestedAt);
      writeClientCache(key, fresh);
      setAudit(fresh);
      setTelemetry(fresh.telemetry);
      setStep(2);
    } catch {
      setError("Could not reach the audit endpoint. Check your connection.");
    } finally {
      setBusy(null);
    }
  }, [notes, thesis]);

  const runBrief = useCallback(async () => {
    if (!audit || !progress.canProceed) return;
    setBusy("brief");
    setError(null);
    const requestedAt = Date.now();

    try {
      const response = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thesis,
          notes,
          stage1: audit.stage1,
          stage2: audit.stage2,
          decisions: { decisions: decisionList },
        }),
      });

      const payload = (await response.json()) as BriefResponse | ApiError;
      if (!response.ok) {
        const failure = payload as ApiError;
        setError(failure.error ?? "The brief could not be generated.");
        return;
      }

      const fresh = payload as BriefResponse;
      writeClientCache(
        await cacheKey(
          "brief",
          thesis,
          normalizeForHash(notes),
          JSON.stringify(decisionList),
        ),
        fresh,
      );
      setBrief(fresh);
      setTelemetry(fresh.telemetry);
      setAgentMs((current) => current + (Date.now() - requestedAt));
      setFinishedAt(Date.now());
      setStep(4);
    } catch {
      setError("Could not reach the brief endpoint. Check your connection.");
    } finally {
      setBusy(null);
    }
  }, [audit, decisionList, notes, progress.canProceed, thesis]);

  const restart = useCallback(() => {
    setStep(1);
    setAudit(null);
    setBrief(null);
    setDecisions({});
    setError(null);
    setStartedAt(null);
    setFinishedAt(null);
    setConfidenceBefore(null);
    setConfidenceAfter(null);
    setAgentMs(0);
  }, []);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-5">
        <Wordmark />
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <p className="font-[family-name:var(--font-mono)] text-[10px] leading-relaxed tracking-[0.1em] uppercase text-[color:var(--color-ink-faint)]">
            HETIC 2026 · free tier only · no login · $0.00
          </p>
          <AiDisclosure />
        </div>
      </header>

      <StepperRail current={step} completed={completed} onNavigate={setStep} />

      <p
        className="mx-auto max-w-6xl px-6 pt-4 text-sm text-[color:var(--color-ink-soft)]"
        aria-live="polite"
      >
        <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-[color:var(--color-accent)]">
          Step {step} of 4 ·{" "}
        </span>
        {STEP_GUIDE[step]}
      </p>

      <main className="mx-auto max-w-6xl px-6 py-6 pb-28">
        {step === 1 ? (
          <StepInput
            thesis={thesis}
            notes={notes}
            sampleId={sampleId}
            busy={busy === "audit"}
            error={error}
            confidenceBefore={confidenceBefore}
            onConfidence={setConfidenceBefore}
            onThesis={(value) => {
              setThesis(value);
              setSampleId(null);
            }}
            onNotes={(value) => {
              setNotes(value);
              setSampleId(null);
            }}
            onSample={applySample}
            onRun={() => void runAudit()}
          />
        ) : null}

        {step === 2 && audit ? (
          <StepAudit
            audit={audit}
            confidenceBefore={confidenceBefore}
            onCite={setActiveQuoteId}
            onContinue={() => setStep(3)}
          />
        ) : null}

        {step === 3 && audit ? (
          <StepCheckpoint
            audit={audit}
            decisions={decisions}
            confidenceBefore={confidenceBefore}
            confidenceAfter={confidenceAfter}
            onConfidenceAfter={setConfidenceAfter}
            busy={busy === "brief"}
            error={error}
            onCite={setActiveQuoteId}
            onDecision={(tensionId, patch) =>
              setDecisions((current) => ({
                ...current,
                [tensionId]: {
                  ...(current[tensionId] ?? {
                    tensionId,
                    selectedOptionId: "",
                    founderRationale: "",
                    disagreedWithAgent: false,
                  }),
                  ...patch,
                },
              }))
            }
            onGenerate={() => void runBrief()}
          />
        ) : null}

        {step === 4 && audit && brief ? (
          <StepBrief
            thesis={thesis}
            audit={audit}
            brief={brief}
            decisions={decisionList}
            elapsedMs={
              startedAt && finishedAt ? finishedAt - startedAt : null
            }
            ledger={buildLedger({ startedAt, finishedAt, agentMs })}
            confidenceBefore={confidenceBefore}
            confidenceAfter={confidenceAfter}
            onCite={setActiveQuoteId}
          />
        ) : null}

        {brief || audit ? (
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              onClick={restart}
              className="font-[family-name:var(--font-mono)] text-[10px] tracking-[0.12em] uppercase text-[color:var(--color-ink-faint)] underline underline-offset-4 hover:text-[color:var(--color-ink)]"
            >
              Start a new run
            </button>
          </div>
        ) : null}
      </main>

      <TelemetryHud telemetry={telemetry} />

      <CitationDrawer
        quoteId={activeQuoteId}
        index={audit?.index ?? null}
        onClose={() => setActiveQuoteId(null)}
        onNavigate={setActiveQuoteId}
      />

      <div className="sr-only" aria-live="polite">
        {progress.resolved} of {progress.total} tensions resolved.
      </div>
    </div>
  );
}
