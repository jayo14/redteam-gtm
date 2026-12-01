"use client";

import { ArrowLeft, ArrowRight, Keyboard } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { QuoteIndex } from "@/lib/schemas/quotes";

/**
 * The context check. A founder should be able to see the exact words behind any
 * summary — trusting the paraphrase is the failure mode this product exists to
 * prevent. Consecutive quotes are one keypress away so checking context never
 * requires closing the drawer, scrolling, and finding the previous citation.
 */
export function CitationDrawer({
  quoteId,
  index,
  onClose,
  onNavigate,
}: {
  quoteId: string | null;
  index: QuoteIndex | null;
  onClose: () => void;
  onNavigate: (id: string) => void;
}) {
  const quote = index?.quotes.find((q) => q.id === quoteId);
  const position = quote ? quote.position : -1;
  const previous = index && position > 0 ? index.quotes[position - 1] : undefined;
  const next =
    index && position >= 0 ? index.quotes[position + 1] : undefined;

  return (
    <Dialog open={Boolean(quoteId && quote)} onOpenChange={(open) => !open && onClose()}>
      {quote ? (
        <DialogContent
          title={`Raw quote · ${quote.id}`}
          description="The original text behind this citation"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" && previous) {
              event.preventDefault();
              onNavigate(previous.id);
            }
            if (event.key === "ArrowRight" && next) {
              event.preventDefault();
              onNavigate(next.id);
            }
          }}
        >
          <p className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[color:var(--color-ink-faint)]">
            {quote.speaker ? `${quote.speaker} · ` : ""}
            quote {position + 1} of {index?.quotes.length ?? 0}
          </p>
          <blockquote className="mt-3 border-l-2 border-[color:var(--color-accent)] pl-4 font-[family-name:var(--font-display)] text-xl leading-snug">
            {quote.text}
          </blockquote>

          {previous || next ? (
            <div className="mt-5 space-y-2 border-t border-[color:var(--color-rule)] pt-3">
              {previous ? (
                <p className="text-xs leading-relaxed text-[color:var(--color-ink-faint)]">
                  <span className="font-[family-name:var(--font-mono)] text-[10px] mr-2">
                    {previous.id}
                  </span>
                  {previous.text}
                </p>
              ) : null}
              {next ? (
                <p className="text-xs leading-relaxed text-[color:var(--color-ink-faint)]">
                  <span className="font-[family-name:var(--font-mono)] text-[10px] mr-2">
                    {next.id}
                  </span>
                  {next.text}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[color:var(--color-rule)] pt-3">
            <button
              type="button"
              onClick={() => previous && onNavigate(previous.id)}
              disabled={!previous}
              className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-soft)] transition-colors hover:text-[color:var(--color-accent)] disabled:pointer-events-none disabled:opacity-35"
            >
              <ArrowLeft size={12} /> previous
            </button>
            <span className="hidden items-center gap-1 font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.1em] text-[color:var(--color-ink-faint)] sm:flex">
              <Keyboard size={11} /> arrow keys
            </span>
            <button
              type="button"
              onClick={() => next && onNavigate(next.id)}
              disabled={!next}
              className="inline-flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-ink-soft)] transition-colors hover:text-[color:var(--color-accent)] disabled:pointer-events-none disabled:opacity-35"
            >
              next <ArrowRight size={12} />
            </button>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
