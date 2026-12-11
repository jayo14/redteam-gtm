"use client";

import { useMemo } from "react";
import { ArrowRight, Loader2, Lock } from "lucide-react";
import { CitationPill } from "@/components/citation-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfidencePicker } from "@/components/confidence-picker";
import type { AuditResponse } from "@/lib/schemas/api";
import {
  MIN_CORRECTION_CHARS,
  MIN_RATIONALE_CHARS,
  OVERRIDE_AGENT,
  validateCheckpoint,
  type CheckpointError,
  type HumanCheckpointDecision,
} from "@/lib/schemas/decisions";
import { cn } from "@/lib/utils";

interface StepCheckpointProps {
  audit: AuditResponse;
  decisions: Record<string, HumanCheckpointDecision>;
  confidenceBefore: number | null;
  confidenceAfter: number | null;
  onConfidenceAfter: (value: number) => void;
  busy: boolean;
  error: string | null;
  onDecision: (tensionId: string, patch: Partial<HumanCheckpointDecision>) => void;
  onCite: (id: string) => void;
  onGenerate: () => void;
}

function emptyDecision(tensionId: string): HumanCheckpointDecision {
  return {
    tensionId,
    selectedOptionId: "",
    founderRationale: "",
    disagreedWithAgent: false,
  };
}

export function StepCheckpoint({
  audit,
  decisions,
  confidenceBefore,
  confidenceAfter,
  onConfidenceAfter,
  busy,
  error,
  onDecision,
  onCite,
  onGenerate,
}: StepCheckpointProps) {
  const tensions = audit.stage2.tensions;
  const list = useMemo(
    () =>
      tensions.map(
        (tension) => decisions[tension.id] ?? emptyDecision(tension.id),
      ),
    [decisions, tensions],
  );

  const validation = useMemo(
    () => validateCheckpoint({ decisions: list }, tensions),
    [list, tensions],
  );

  const errorFor = (tensionId: string, field: CheckpointError["field"]) =>
    validation.ok
      ? undefined
      : validation.errors.find(
          (issue) => issue.tensionId === tensionId && issue.field === field,
        )?.message;

  const resolvedCount = tensions.filter((tension) => {
    const decision = decisions[tension.id];
    return (
      decision?.selectedOptionId &&
      decision.founderRationale.trim().length >= MIN_RATIONALE_CHARS &&
      (decision.selectedOptionId !== OVERRIDE_AGENT &&
      !decision.disagreedWithAgent
        ? true
        : (decision.correctionNote?.trim().length ?? 0) >= MIN_CORRECTION_CHARS)
    );
  }).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-eyebrow">Stage 03 · Human judgment checkpoint</p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-tight">
            Three calls only you can make
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--color-ink-soft)]">
            The agent found the conflict. It cannot know your market, your
            runway, or what you have already tried. Pick a stance and say why —
            in your own words, at least {MIN_RATIONALE_CHARS} characters.
          </p>
        </div>
        <Badge
          className={cn(
            "px-2 py-1",
            resolvedCount === tensions.length
              ? "border-[color:var(--color-ok)] text-[color:var(--color-ok)]"
              : "border-[color:var(--color-rule-strong)] text-[color:var(--color-ink-soft)]",
          )}
        >
          {resolvedCount} / {tensions.length} resolved
        </Badge>
      </div>

      <ol className="space-y-5">
        {tensions.map((tension, index) => {
          const decision = decisions[tension.id] ?? emptyDecision(tension.id);
          const overriding =
            decision.selectedOptionId === OVERRIDE_AGENT ||
            decision.disagreedWithAgent;
          const rationaleLength = decision.founderRationale.trim().length;

          return (
            <li
              key={tension.id}
              className="border border-[color:var(--color-rule)] bg-[color:var(--color-paper-raised)]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[color:var(--color-rule)] px-5 py-3">
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[color:var(--color-ink-faint)]">
                    Tension {index + 1} of {tensions.length} · {tension.id}
                  </p>
                  <h3 className="mt-1 font-[family-name:var(--font-display)] text-xl leading-snug tracking-tight">
                    {tension.title}
                  </h3>
                </div>
              </div>

              <div className="grid gap-0 md:grid-cols-2 md:divide-x md:divide-[color:var(--color-rule)]">
                <div className="px-5 py-4">
                  <p className="label-eyebrow">Your thesis assumes</p>
                  <p className="mt-1 text-sm leading-relaxed">
                    {tension.founderAssumption}
                  </p>
                </div>
                <div className="border-t border-[color:var(--color-rule)] px-5 py-4 md:border-t-0">
                  <p className="label-eyebrow">The notes disagree</p>
                  <p className="mt-1 text-sm leading-relaxed">
                    {tension.disconfirmingEvidence}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[color:var(--color-rule)] px-5 py-2.5">
                <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  supports
                </span>
                {tension.supportingQuoteIds.map((id) => (
                  <CitationPill key={id} id={id} onCite={onCite} />
                ))}
                <span className="ml-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  contradicts
                </span>
                {tension.contradictingQuoteIds.map((id) => (
                  <CitationPill key={id} id={id} onCite={onCite} />
                ))}
              </div>

              <div className="space-y-2 border-t border-[color:var(--color-rule)] px-5 py-4">
                <p className="label-eyebrow">Your stance</p>
                <div className="grid gap-2">
                  {tension.options.map((option) => {
                    const selected = decision.selectedOptionId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() =>
                          onDecision(tension.id, {
                            selectedOptionId: option.id,
                            disagreedWithAgent: false,
                          })
                        }
                        className={cn(
                          "flex items-start gap-3 border px-3 py-2.5 text-left transition-colors",
                          selected
                            ? "border-[color:var(--color-ink)] bg-[color:var(--color-paper)]"
                            : "border-[color:var(--color-rule)] hover:border-[color:var(--color-rule-strong)]",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border",
                            selected
                              ? "border-[color:var(--color-ink)]"
                              : "border-[color:var(--color-rule-strong)]",
                          )}
                          aria-hidden
                        >
                          {selected ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-ink)]" />
                          ) : null}
                        </span>
                        <span>
                          <span className="block text-sm font-medium">
                            {option.label}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                            {option.tradeoff}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 border border-dashed px-3 py-2.5",
                      overriding
                        ? "border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)]/40"
                        : "border-[color:var(--color-rule-strong)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 accent-[color:var(--color-accent)]"
                      checked={overriding}
                      onChange={(event) =>
                        onDecision(tension.id, {
                          selectedOptionId: event.target.checked
                            ? OVERRIDE_AGENT
                            : "",
                          disagreedWithAgent: event.target.checked,
                        })
                      }
                    />
                    <span>
                      <span className="block text-sm font-medium">
                        Agent misread the context
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                        Say what it got wrong. Your correction is passed into the
                        brief as fact.
                      </span>
                    </span>
                  </label>

                  {overriding ? (
                    <Textarea
                      className="min-h-[64px] font-[family-name:var(--font-sans)] text-sm"
                      placeholder="That quote was from a different cohort — the department already pays for a tool."
                      value={decision.correctionNote ?? ""}
                      onChange={(event) =>
                        onDecision(tension.id, {
                          correctionNote: event.target.value,
                        })
                      }
                      aria-label={`Correction for ${tension.id}`}
                    />
                  ) : null}
                </div>

                {errorFor(tension.id, "selectedOptionId") ? (
                  <p className="text-xs text-[color:var(--color-accent)]">
                    {errorFor(tension.id, "selectedOptionId")}
                  </p>
                ) : null}

                <div className="pt-1">
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor={`rationale-${tension.id}`}
                      className="label-eyebrow"
                    >
                      Why — in your words
                    </label>
                    <span
                      className={cn(
                        "font-[family-name:var(--font-mono)] text-[10px]",
                        rationaleLength >= MIN_RATIONALE_CHARS
                          ? "text-[color:var(--color-ok)]"
                          : "text-[color:var(--color-ink-faint)]",
                      )}
                    >
                      {rationaleLength} / {MIN_RATIONALE_CHARS}
                    </span>
                  </div>
                  <Textarea
                    id={`rationale-${tension.id}`}
                    className="mt-1.5 min-h-[68px] font-[family-name:var(--font-sans)] text-sm"
                    placeholder="We can reach the TAs directly, and two of them already budget for this."
                    value={decision.founderRationale}
                    onChange={(event) =>
                      onDecision(tension.id, {
                        founderRationale: event.target.value,
                      })
                    }
                    aria-invalid={
                      Boolean(errorFor(tension.id, "founderRationale")) ||
                      undefined
                    }
                  />
                  {errorFor(tension.id, "founderRationale") ? (
                    <p className="mt-1 text-xs text-[color:var(--color-accent)]">
                      {errorFor(tension.id, "founderRationale")}
                    </p>
                  ) : null}
                  {errorFor(tension.id, "correctionNote") ? (
                    <p className="mt-1 text-xs text-[color:var(--color-accent)]">
                      {errorFor(tension.id, "correctionNote")}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <section className="border border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper-raised)] p-5">
        <ConfidencePicker
          value={confidenceAfter}
          onChange={onConfidenceAfter}
          legend="Now that you have seen the evidence: how sure are you that people will pay?"
          hint={
            confidenceBefore !== null
              ? `Before the audit you said ${confidenceBefore}/5. Be honest; the brief records the change.`
              : undefined
          }
        />
      </section>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] px-3 py-2 text-sm text-[color:var(--color-accent)]"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[color:var(--color-rule)] pt-5">
        <p className="flex max-w-md items-start gap-2 text-xs leading-relaxed text-[color:var(--color-ink-faint)]">
          <Lock size={13} className="mt-0.5 shrink-0" />
          The brief is locked until all three rationales are written and you re-rate your confidence. This is
          enforced by the API too, not just this button.
        </p>
        <Button
          size="lg"
          onClick={onGenerate}
          disabled={busy || !validation.ok || confidenceAfter === null}
          title={
            validation.ok && confidenceAfter !== null
              ? undefined
              : "Resolve all three tensions and re-rate your confidence to unlock the brief."
          }
        >
          {busy ? (
            <>
              <Loader2 size={15} className="animate-spin" /> Writing brief…
            </>
          ) : (
            <>
              Generate grounded brief <ArrowRight size={15} />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
