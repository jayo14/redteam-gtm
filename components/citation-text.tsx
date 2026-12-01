"use client";

import { Fragment } from "react";
import { INLINE_CITATION_RE } from "@/lib/agent/citations";

/**
 * Renders prose, turning every `[Q-XX]` into a button that opens the raw quote.
 * The ID is never decorative: if it is on screen, it is clickable.
 */
export function CitationText({
  text,
  onCite,
  className,
}: {
  text: string;
  onCite: (id: string) => void;
  className?: string;
}) {
  const parts: Array<{ type: "text" | "cite"; value: string }> = [];
  let lastIndex = 0;
  const regex = new RegExp(INLINE_CITATION_RE.source, "g");

  for (const match of text.matchAll(regex)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, index) });
    }
    parts.push({ type: "cite", value: match[1] });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }

  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.type === "text" ? (
          <Fragment key={index}>{part.value}</Fragment>
        ) : (
          <CitationPill key={index} id={part.value} onCite={onCite} />
        ),
      )}
    </span>
  );
}

export function CitationPill({
  id,
  onCite,
  active = false,
}: {
  id: string;
  onCite: (id: string) => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onCite(id)}
      className="mx-0.5 inline-flex items-baseline rounded-sm border border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper-raised)] px-1 align-baseline font-[family-name:var(--font-mono)] text-[10px] leading-[1.6] text-[color:var(--color-ink-soft)] transition-colors hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
      aria-label={`Show quote ${id}`}
      data-active={active || undefined}
    >
      {id}
    </button>
  );
}
