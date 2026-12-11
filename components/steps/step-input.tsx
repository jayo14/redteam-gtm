"use client";

import { useMemo, useRef } from "react";
import { ArrowRight, FileText, Loader2, Sparkles, Upload } from "lucide-react";
import { SAMPLE_DATASETS } from "@/data/samples";
import { MAX_QUOTES, MAX_WORDS, indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { anonymizeText } from "@/lib/pii";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfidencePicker } from "@/components/confidence-picker";
import { HowItWorks } from "@/components/how-it-works";

interface StepInputProps {
  thesis: string;
  notes: string;
  sampleId: string | null;
  busy: boolean;
  error: string | null;
  confidenceBefore: number | null;
  onConfidence: (value: number) => void;
  onThesis: (value: string) => void;
  onNotes: (value: string) => void;
  onSample: (id: string) => void;
  onRun: () => void;
}

export function StepInput({
  thesis,
  notes,
  sampleId,
  busy,
  error,
  confidenceBefore,
  onConfidence,
  onThesis,
  onNotes,
  onSample,
  onRun,
}: StepInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  // Runs the real Stage 0 splitter in the browser, on every keystroke. This is
  // the same pure function the server re-runs, so the preview cannot drift from
  // what the audit will actually cite — and it costs zero tokens to show.
  const stage0 = useMemo(() => indexDiscoveryNotes(notes), [notes]);
  const pii = stage0.pii;
  const words = useMemo(
    () => (notes.trim() ? notes.trim().split(/\s+/).length : 0),
    [notes],
  );
  const overBudget = words > MAX_WORDS;
  const quotes = notes.trim() ? stage0.index.quotes.length : 0;
  const keptWords = stage0.index.wordCount;
  const dropped = stage0.index.droppedCount;
  const wordFill = Math.min(100, Math.round((keptWords / MAX_WORDS) * 100));
  const canRun =
    thesis.trim().length >= 20 &&
    notes.trim().length >= 80 &&
    confidenceBefore !== null &&
    !busy;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    onNotes(text);
  }

  return (
    <div className="space-y-8">
      <HowItWorks />
      <section aria-labelledby="thesis-heading">
        <div className="flex items-baseline justify-between">
          <h2
            id="thesis-heading"
            className="font-[family-name:var(--font-display)] text-2xl tracking-tight"
          >
            What are you about to build?
          </h2>
          <span className="label-eyebrow">{thesis.trim().length} / 20 min</span>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-[color:var(--color-ink-soft)]">
          One paragraph: the target user, the problem, the solution and what you
          intend to charge. This is the claim the audit will attack.
        </p>
        <Textarea
          className="mt-3 min-h-[92px] font-[family-name:var(--font-sans)] text-[15px]"
          placeholder="We are building a ... for ... because ... We plan to charge ..."
          value={thesis}
          onChange={(event) => onThesis(event.target.value)}
          aria-label="Startup thesis"
        />
      </section>

      <section aria-labelledby="notes-heading">
        <div className="flex items-baseline justify-between">
          <h2
            id="notes-heading"
            className="font-[family-name:var(--font-display)] text-2xl tracking-tight"
          >
            Paste your discovery notes
          </h2>
          <span className="label-eyebrow">
            {words} words · cap {MAX_WORDS}
          </span>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-[color:var(--color-ink-soft)]">
          Raw interviews, survey responses or forum threads. Every line becomes a
          numbered quote the agent must cite.
        </p>

        <p className="mt-3 flex items-center gap-2 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[color:var(--color-ink-faint)]">
          <Sparkles size={12} /> New here? One click fills both fields
        </p>

        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {SAMPLE_DATASETS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSample(sample.id)}
              className={cn(
                "border p-4 text-left transition-colors",
                sampleId === sample.id
                  ? "border-[color:var(--color-ink)] bg-[color:var(--color-paper-raised)]"
                  : "border-[color:var(--color-rule)] hover:border-[color:var(--color-rule-strong)] hover:bg-white",
              )}
              aria-pressed={sampleId === sample.id}
            >
              <span className="flex items-center gap-2 font-[family-name:var(--font-mono)] text-[10px] tracking-[0.12em] uppercase text-[color:var(--color-ink-faint)]">
                <FileText size={12} />
                synthetic · {sample.interviewCount} interviews
              </span>
              <span className="mt-1.5 block text-sm font-medium">
                {sample.title}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-[color:var(--color-ink-soft)]">
                {sample.subtitle}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="quiet"
            size="sm"
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={13} /> Upload .txt or .md
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="sr-only"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <span className="text-xs text-[color:var(--color-ink-faint)]">
            or paste below
          </span>
        </div>

        <Textarea
          className="mt-3 min-h-[220px]"
          placeholder={"Amara: We use one Google Sheet, updated by hand after every session.\nTunde: The sheet breaks whenever the class list changes..."}
          value={notes}
          onChange={(event) => onNotes(event.target.value)}
          aria-label="Discovery notes"
        />

        <div className="mt-2 border border-[color:var(--color-rule)] bg-[color:var(--color-paper-raised)] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-[family-name:var(--font-mono)] text-[10px] tracking-[0.06em] text-[color:var(--color-ink-soft)]">
            <span className="uppercase text-[color:var(--color-ink-faint)]">
              Stage 0 preview · local
            </span>
            <span>
              <span className="text-[color:var(--color-ink)]">{quotes}</span>{" "}
              quote{quotes === 1 ? "" : "s"} indexed
              <span className="text-[color:var(--color-ink-faint)]">
                {" "}
                (max {MAX_QUOTES})
              </span>
            </span>
            <span>
              <span className="text-[color:var(--color-ink)]">{keptWords}</span>{" "}
              / {MAX_WORDS} words kept
            </span>
            <span className="text-[color:var(--color-ok)]">0 tokens spent</span>
          </div>
          <div
            className="mt-2 h-1 w-full bg-[color:var(--color-rule)]"
            role="progressbar"
            aria-label="Word budget used"
            aria-valuemin={0}
            aria-valuemax={MAX_WORDS}
            aria-valuenow={Math.min(keptWords, MAX_WORDS)}
          >
            <div
              className={cn(
                "h-full transition-[width] duration-200",
                dropped > 0
                  ? "bg-[color:var(--color-warn)]"
                  : "bg-[color:var(--color-ink)]",
              )}
              style={{ width: `${wordFill}%` }}
            />
          </div>
          {dropped > 0 ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-[color:var(--color-warn)]">
              {dropped} tail quote{dropped === 1 ? "" : "s"} will be left out
              to stay inside the free-tier ceiling — the audit states this
              explicitly rather than shrinking your evidence silently.
            </p>
          ) : null}
        </div>

        {overBudget ? (
          <p className="mt-2 border-l-2 border-[color:var(--color-warn)] bg-[color:var(--color-warn-soft)] px-3 py-2 text-xs text-[color:var(--color-warn)]">
            {words - MAX_WORDS} words over the free-tier ceiling. The tail of your
            notes will be omitted — the audit will say exactly how many quotes
            were dropped rather than silently shrinking your evidence.
          </p>
        ) : null}

        {pii.length > 0 ? (
          <div className="mt-2 border-l-2 border-[color:var(--color-warn)] bg-[color:var(--color-warn-soft)] px-3 py-2">
            <p className="text-xs font-medium text-[color:var(--color-warn)]">
              {pii.length} possible personal identifier
              {pii.length === 1 ? "" : "s"} detected. This text is sent to a
              third-party free tier that may log prompts.
            </p>
            <ul className="mt-1 space-y-0.5">
              {pii.slice(0, 4).map((finding, index) => (
                <li
                  key={`${finding.type}-${index}`}
                  className="font-[family-name:var(--font-mono)] text-[11px] text-[color:var(--color-ink-soft)]"
                >
                  line {finding.line} · {finding.type} · {finding.masked}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-1.5 text-[11px] font-medium text-[color:var(--color-accent)] underline underline-offset-2"
              onClick={() => onNotes(anonymizeText(notes).text)}
            >
              Anonymize before sending
            </button>
          </div>
        ) : null}
      </section>

      <section className="border border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper-raised)] p-5">
        <ConfidencePicker
          value={confidenceBefore}
          onChange={onConfidence}
          legend="Before you see anything: how sure are you that people will pay for this?"
          hint="Commit to a number first. We will show you what the evidence did to it."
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--color-rule)] pt-5">
        <p className="max-w-md text-xs leading-relaxed text-[color:var(--color-ink-faint)]">
          Stage 0 runs entirely in your browser: quotes are numbered locally
          before anything is sent. Nothing is stored server-side.
        </p>
        {confidenceBefore === null ? (
          <p className="text-xs text-[color:var(--color-accent)]">Rate your confidence to continue.</p>
        ) : null}
        <Button size="lg" onClick={onRun} disabled={!canRun}>
          {busy ? (
            <>
              <Loader2 size={15} className="animate-spin" /> Audit running…
            </>
          ) : (
            <>
              Run the audit <ArrowRight size={15} />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
