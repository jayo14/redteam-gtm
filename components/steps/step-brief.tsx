"use client";

import { Download, FileJson, ShieldCheck } from "lucide-react";
import { CitationText } from "@/components/citation-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AuditResponse, BriefResponse } from "@/lib/schemas/api";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";
import { MANUAL_BASELINE_MINUTES, confidenceShift, formatDuration, type TimeLedger } from "@/lib/ledger";
import { briefToJson, briefToMarkdown, downloadFile, exportFilename } from "@/lib/export";

interface StepBriefProps {
  thesis: string;
  audit: AuditResponse;
  brief: BriefResponse;
  decisions: HumanCheckpointDecision[];
  elapsedMs: number | null;
  ledger: TimeLedger | null;
  confidenceBefore: number | null;
  confidenceAfter: number | null;
  onCite: (id: string) => void;
}

export function StepBrief({
  thesis,
  audit,
  brief,
  decisions,
  elapsedMs,
  ledger,
  confidenceBefore,
  confidenceAfter,
  onCite,
}: StepBriefProps) {
  const shift = confidenceShift(confidenceBefore, confidenceAfter);
  const result = brief.brief;
  const degraded = brief.telemetry.degraded;

  function handleExport(kind: "md" | "json") {
    const input = { thesis, audit, decisions, brief, elapsedMs, ledger, confidenceBefore, confidenceAfter };
    if (kind === "md") {
      downloadFile(exportFilename("md"), briefToMarkdown(input), "text/markdown");
    } else {
      downloadFile(
        exportFilename("json"),
        briefToJson(input),
        "application/json",
      );
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-eyebrow">Stage 04 · Grounded brief</p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-tight">
            Your go-to-market brief
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--color-ink-soft)]">
            Written after your decisions, bound to them, and citing only quotes
            that exist in your notes.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport("md")}>
            <Download size={13} /> Markdown
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("json")}>
            <FileJson size={13} /> JSON
          </Button>
        </div>
      </div>

      {ledger || shift ? (
        <section aria-labelledby="proof-heading" className="grid gap-px border border-[color:var(--color-ink)] bg-[color:var(--color-ink)] md:grid-cols-2">
          {shift ? (
            <div className="bg-[color:var(--color-paper-raised)] p-5">
              <p id="proof-heading" className="label-eyebrow">Your judgment, measured</p>
              <p className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-none">
                {shift.before}/5 <span className="text-[color:var(--color-accent)]">→</span> {shift.after}/5
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">{shift.summary}</p>
            </div>
          ) : null}
          {ledger ? (
            <div className="bg-[color:var(--color-paper-raised)] p-5">
              <p className="label-eyebrow">Time ledger · this run</p>
              <p className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-none">
                {formatDuration(ledger.totalMs)}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                Agent compute {formatDuration(ledger.agentMs)} · your judgment {formatDuration(ledger.humanMs)}.
                Measured from &ldquo;Run the audit&rdquo; to this brief; pasting notes is not counted.
                {MANUAL_BASELINE_MINUTES !== null
                  ? ` Manual baseline for this dataset: ${MANUAL_BASELINE_MINUTES} min.`
                  : ""}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {degraded ? (
        <p className="border-l-2 border-[color:var(--color-warn)] bg-[color:var(--color-warn-soft)] px-3 py-2 text-xs leading-relaxed text-[color:var(--color-warn)]">
          Produced by the deterministic engine (0 tokens) because the free-tier
          providers were unavailable. The structure and grounding are identical;
          the prose is template-composed.
        </p>
      ) : null}

      <section className="border-l-2 border-[color:var(--color-accent)] pl-5">
        <p className="label-eyebrow">Target wedge</p>
        <p className="mt-1 font-[family-name:var(--font-display)] text-2xl leading-snug tracking-tight">
          {result.wedge}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-[color:var(--color-ink-soft)]">
          {result.positioningStatement}
        </p>
      </section>

      <section aria-labelledby="objections-heading" className="space-y-3">
        <h3 id="objections-heading" className="label-eyebrow">
          Top 3 verified objections
        </h3>
        <ol className="grid gap-3 md:grid-cols-3">
          {result.topObjections.map((objection, index) => (
            <li
              key={index}
              className="flex flex-col border border-[color:var(--color-rule)] bg-[color:var(--color-paper-raised)] p-4"
            >
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[color:var(--color-ink-faint)]">
                0{index + 1}
              </span>
              <p className="mt-1 text-sm font-medium leading-snug">
                {objection.objection}
              </p>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-[color:var(--color-ink-soft)]">
                {objection.counterMessaging}
              </p>
              <div className="mt-3 border-t border-[color:var(--color-rule)] pt-2">
                <CitationText
                  text={objection.quoteIds.map((id) => `[${id}]`).join(" ")}
                  onCite={onCite}
                  className="text-[color:var(--color-ink-faint)]"
                />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section aria-labelledby="anti-heading">
          <h3 id="anti-heading" className="label-eyebrow">
            Do not build yet
          </h3>
          <ul className="mt-2 space-y-2">
            {result.antiRoadmap.map((item, index) => (
              <li
                key={index}
                className="border border-[color:var(--color-rule)] bg-[color:var(--color-paper-raised)] p-3"
              >
                <p className="text-sm font-medium">{item.feature}</p>
                <p className="mt-1 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                  {item.why}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="questions-heading">
          <h3 id="questions-heading" className="label-eyebrow">
            Next 5 discovery questions
          </h3>
          <ol className="mt-2 space-y-2">
            {result.nextQuestions.map((question, index) => (
              <li key={index} className="flex gap-2.5 text-sm leading-relaxed">
                <span className="font-[family-name:var(--font-mono)] text-[10px] text-[color:var(--color-ink-faint)]">
                  {index + 1}
                </span>
                {question}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="log-heading">
        <div className="flex items-center gap-2">
          <ShieldCheck size={14} className="text-[color:var(--color-ok)]" />
          <h3 id="log-heading" className="label-eyebrow">
            Founder decision log — agent vs human
          </h3>
        </div>
        <div className="mt-2 overflow-x-auto border border-[color:var(--color-rule)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[color:var(--color-paper-raised)]">
                <th className="border-b border-[color:var(--color-rule)] px-3 py-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  Tension
                </th>
                <th className="border-b border-[color:var(--color-rule)] px-3 py-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  Agent flagged
                </th>
                <th className="border-b border-[color:var(--color-rule)] px-3 py-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  You decided
                </th>
                <th className="border-b border-[color:var(--color-rule)] px-3 py-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  Your rationale
                </th>
              </tr>
            </thead>
            <tbody>
              {result.decisionLog.map((entry) => (
                <tr key={entry.tensionId} className="align-top">
                  <td className="border-b border-[color:var(--color-rule)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-[10px]">
                    {entry.tensionId}
                  </td>
                  <td className="border-b border-[color:var(--color-rule)] px-3 py-2.5 text-[color:var(--color-ink-soft)]">
                    {entry.agentFlagged}
                  </td>
                  <td className="border-b border-[color:var(--color-rule)] px-3 py-2.5 font-medium">
                    {entry.humanDecided}
                  </td>
                  <td className="border-b border-[color:var(--color-rule)] px-3 py-2.5 text-[color:var(--color-ink-soft)]">
                    {entry.rationale}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-[color:var(--color-rule)] bg-[color:var(--color-paper-raised)] px-4 py-3">
        <p className="label-eyebrow">Evidence map</p>
        <p className="mt-1 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
          {audit.index.quotes.length} quotes indexed. Any claim above that cites
          a{" "}
          <Badge className="border-[color:var(--color-rule-strong)] text-[color:var(--color-ink-soft)]">
            Q-XX
          </Badge>{" "}
          token resolves to the raw text in your notes.
          {audit.diagnostics.ungrounded.length > 0
            ? ` ${audit.diagnostics.ungrounded.length} fabricated citation(s) were removed before you saw this brief.`
            : " Zero fabricated citations detected."}
        </p>
        {audit.diagnostics.droppedReason ? (
          <p className="mt-2 text-xs text-[color:var(--color-warn)]">
            {audit.diagnostics.droppedReason}
          </p>
        ) : null}
      </section>
    </div>
  );
}
