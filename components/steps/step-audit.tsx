"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { CitationPill } from "@/components/citation-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AuditResponse } from "@/lib/schemas/api";
import {
  SIGNAL_CATEGORIES,
  type SignalCategory,
} from "@/lib/schemas/quotes";
import { SIGNAL_LABELS } from "@/lib/schemas/signals";
import { BIAS_ALERT_LABELS } from "@/lib/schemas/tensions";
import { cn } from "@/lib/utils";

const CATEGORY_STYLES: Record<SignalCategory, string> = {
  REAL_PAIN: "text-[color:var(--color-signal-pain)] border-[color:var(--color-signal-pain)]",
  WTP_SIGNAL: "text-[color:var(--color-signal-wtp)] border-[color:var(--color-signal-wtp)]",
  EXISTING_WORKAROUND:
    "text-[color:var(--color-signal-workaround)] border-[color:var(--color-signal-workaround)]",
  POLITE_FLATTERY:
    "text-[color:var(--color-signal-flattery)] border-[color:var(--color-signal-flattery)]",
};

const VERDICT: Record<string, { headline: string; tone: string; bar: string }> = {
  HIGH: {
    headline: "The evidence does not yet support your thesis.",
    tone: "text-[color:var(--color-accent)]",
    bar: "bg-[color:var(--color-accent)]",
  },
  MEDIUM: {
    headline: "Plausible, but unproven where it matters.",
    tone: "text-[color:var(--color-warn)]",
    bar: "bg-[color:var(--color-warn)]",
  },
  LOW: {
    headline: "No major red flags. Check the sample isn't one-sided.",
    tone: "text-[color:var(--color-ok)]",
    bar: "bg-[color:var(--color-ok)]",
  },
};

export function StepAudit({
  audit,
  confidenceBefore,
  onCite,
  onContinue,
}: {
  audit: AuditResponse;
  confidenceBefore: number | null;
  onCite: (id: string) => void;
  onContinue: () => void;
}) {
  const { stage1, stage2, index, diagnostics, telemetry } = audit;
  const [filter, setFilter] = useState<SignalCategory | "ALL">("ALL");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const verdict = VERDICT[stage2.riskScore];

  const grouped = SIGNAL_CATEGORIES.map((category) => ({
    category,
    items: stage1.signals.filter((signal) => signal.category === category),
  }));
  const visibleGroups = grouped.filter(
    (group) =>
      group.items.length > 0 && (filter === "ALL" || group.category === filter),
  );
  const total = Math.max(1, stage1.signals.length);

  return (
    <div className="space-y-10">
      {telemetry.degraded ? (
        <div className="border-l-2 border-[color:var(--color-warn)] bg-[color:var(--color-warn-soft)] px-4 py-3 text-sm leading-relaxed text-[color:var(--color-warn)]">
          <strong className="font-semibold">Offline engine.</strong> This audit
          was produced by keyword rules, not a language model (0 tokens). It is
          deliberately cautious and never rates a thesis LOW. Add a free Groq
          or Google key for model-written analysis.
          <details className="mt-1 text-xs">
            <summary className="cursor-pointer underline underline-offset-2">
              Why
            </summary>
            <ul className="mt-1 space-y-0.5">
              {diagnostics.notes.map((note, i) => (
                <li key={i}>{note}</li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}

      <section aria-labelledby="verdict-heading" className="border border-[color:var(--color-ink)] bg-[color:var(--color-paper-raised)]">
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-start">
          <div>
            <p className="label-eyebrow">The verdict · {index.quotes.length} quotes read</p>
            <h2
              id="verdict-heading"
              className="mt-2 font-[family-name:var(--font-display)] text-3xl leading-tight tracking-tight md:text-4xl"
            >
              {verdict.headline}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--color-ink-soft)]">
              {stage2.riskReasoning}
            </p>
          </div>
          <div className="md:text-right">
            <p className="label-eyebrow">thesis risk</p>
            <p className={cn("font-[family-name:var(--font-display)] text-5xl leading-none", verdict.tone)}>
              {stage2.riskScore}
            </p>
            {confidenceBefore !== null ? (
              <p className="mt-3 max-w-[16rem] text-xs leading-relaxed text-[color:var(--color-ink-soft)] md:ml-auto">
                Going in, you were{" "}
                <strong className="text-[color:var(--color-ink)]">
                  {confidenceBefore}/5
                </strong>{" "}
                sure people would pay.
              </p>
            ) : null}
          </div>
        </div>

        <div className="border-t border-[color:var(--color-rule)] px-6 py-4">
          <div className="flex h-2 w-full overflow-hidden bg-[color:var(--color-rule)]" role="img" aria-label="Share of each evidence type">
            {grouped.map(({ category, items }) => (
              <span
                key={category}
                style={{ width: `${(items.length / total) * 100}%` }}
                className={cn(
                  "h-full",
                  category === "REAL_PAIN" && "bg-[color:var(--color-signal-pain)]",
                  category === "WTP_SIGNAL" && "bg-[color:var(--color-signal-wtp)]",
                  category === "EXISTING_WORKAROUND" && "bg-[color:var(--color-signal-workaround)]",
                  category === "POLITE_FLATTERY" && "bg-[color:var(--color-signal-flattery)]",
                )}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
            {grouped.map(({ category, items }) => (
              <li key={category} className="flex items-baseline gap-1.5">
                <span className={cn("font-[family-name:var(--font-display)] text-xl", CATEGORY_STYLES[category].split(" ")[0])}>
                  {items.length}
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)]">
                  {SIGNAL_LABELS[category]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {stage2.selectionBiasWarning ? (
        <div className="flex gap-3 border-l-2 border-[color:var(--color-warn)] bg-[color:var(--color-warn-soft)] px-4 py-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[color:var(--color-warn)]" />
          <p className="text-sm leading-relaxed text-[color:var(--color-warn)]">
            <strong className="font-semibold">Selection bias warning.</strong>{" "}
            These notes carry little disconfirming evidence. The agent cannot
            invent the customers you did not interview — treat this audit as a
            floor, not a verdict.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="tensions-heading" className="space-y-4">
        <div>
          <p className="label-eyebrow">What happens next</p>
          <h3 id="tensions-heading" className="mt-1 font-[family-name:var(--font-display)] text-2xl tracking-tight">
            Three calls only you can make
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--color-ink-soft)]">
            Each is a real fork in your strategy, backed by quotes on both sides.
            Open the quotes, then decide in the next step.
          </p>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {stage2.tensions.map((tension, i) => (
            <li key={tension.id} className="flex flex-col border border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper-raised)] p-4">
              <span className="font-[family-name:var(--font-display)] text-3xl leading-none text-[color:var(--color-accent)]">
                {i + 1}
              </span>
              <p className="mt-2 text-[15px] font-medium leading-snug">{tension.title}</p>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                {tension.disconfirmingEvidence}
              </p>
              <div className="mt-3 space-y-1.5 border-t border-[color:var(--color-rule)] pt-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-[4.5rem] font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.08em] text-[color:var(--color-signal-wtp)]">
                    for you
                  </span>
                  {tension.supportingQuoteIds.map((id) => (
                    <CitationPill key={id} id={id} onCite={onCite} />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-[4.5rem] font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.08em] text-[color:var(--color-accent)]">
                    against you
                  </span>
                  {tension.contradictingQuoteIds.map((id) => (
                    <CitationPill key={id} id={id} onCite={onCite} />
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex justify-end">
          <Button size="lg" onClick={onContinue}>
            Make the 3 calls <ArrowRight size={15} />
          </Button>
        </div>
      </section>

      <details className="group border-t border-[color:var(--color-rule)] pt-5">
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <span className="label-eyebrow">
            Show the evidence behind the verdict · {stage1.signals.length} classified quotes · {stage2.biasAlerts.length} bias alert{stage2.biasAlerts.length === 1 ? "" : "s"}
          </span>
          <span className="font-[family-name:var(--font-mono)] text-xs text-[color:var(--color-ink-faint)] group-open:hidden">+</span>
          <span className="hidden font-[family-name:var(--font-mono)] text-xs text-[color:var(--color-ink-faint)] group-open:inline">−</span>
        </summary>
        <div className="mt-6 space-y-8">
      {stage2.biasAlerts.length > 0 ? (
        <section aria-labelledby="bias-heading" className="space-y-3">
          <h3 id="bias-heading" className="label-eyebrow">
            Bias alerts ({stage2.biasAlerts.length})
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {stage2.biasAlerts.map((alert, i) => (
              <Card key={`${alert.type}-${i}`}>
                <CardContent className="pt-4">
                  <Badge className="border-[color:var(--color-accent)] text-[color:var(--color-accent)]">
                    {BIAS_ALERT_LABELS[alert.type]}
                  </Badge>
                  <p className="mt-2 text-sm leading-relaxed">{alert.claim}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {alert.quoteIds.map((id) => (
                      <CitationPill key={id} id={id} onCite={onCite} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
      <section aria-labelledby="signals-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="signals-heading" className="label-eyebrow">
            Classified evidence · {stage1.signals.length} signals
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", ...SIGNAL_CATEGORIES] as const).map((value) => {
              const count =
                value === "ALL"
                  ? stage1.signals.length
                  : (grouped.find((group) => group.category === value)?.items
                      .length ?? 0);
              const active = filter === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-sm border px-2 py-1 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] transition-colors",
                    active
                      ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-paper)]"
                      : "border-[color:var(--color-rule)] text-[color:var(--color-ink-soft)] hover:border-[color:var(--color-rule-strong)]",
                  )}
                >
                  {value === "ALL" ? "All" : SIGNAL_LABELS[value]} {count}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {visibleGroups.map((group) => {
            const isOpen = expanded[group.category] ?? false;
            const shown = isOpen ? group.items : group.items.slice(0, 6);
            return (
              <Card key={group.category}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    {SIGNAL_LABELS[group.category]}
                    <span className="font-[family-name:var(--font-mono)] text-[10px] text-[color:var(--color-ink-faint)]">
                      {group.items.length}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {shown.map((signal) => (
                    <div
                      key={signal.quoteId}
                      className="flex items-start gap-2 border-t border-[color:var(--color-rule)] pt-2 first:border-0 first:pt-0"
                    >
                      <CitationPill id={signal.quoteId} onCite={onCite} />
                      <p className="flex-1 text-[13px] leading-snug">
                        {signal.summary}
                      </p>
                      <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase text-[color:var(--color-ink-faint)]">
                        {signal.confidence[0]}
                      </span>
                    </div>
                  ))}
                  {group.items.length > 6 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((current) => ({
                          ...current,
                          [group.category]: !isOpen,
                        }))
                      }
                      className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[color:var(--color-ink-faint)] underline underline-offset-2 transition-colors hover:text-[color:var(--color-accent)]"
                    >
                      {isOpen
                        ? "Show fewer"
                        : `Show all ${group.items.length}`}
                    </button>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

        </div>
      </details>
    </div>
  );
}
