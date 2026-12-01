import {
  QuoteIndexSchema,
  type IndexedQuote,
  type QuoteIndex,
} from "@/lib/schemas/quotes";
import { scanPii, type PiiFinding } from "@/lib/pii";

/**
 * Stage 0 — deterministic pre-processor. Zero LLM calls, zero network.
 *
 * This is the grounding foundation of the whole product: it turns messy notes
 * into immutable, numbered quotes (`Q-01`…) that every later claim must cite.
 * It is pure, so it can run on the client before anything is sent anywhere, and
 * again on the server to re-verify citations against the same input.
 */

export const MAX_QUOTES = 160;
/**
 * Sized so one full run fits the 6,500-token target: ~1,500 words of notes
 * (~2,000 tokens) plus the thesis and prompt scaffolding lands inside the
 * 2,400-token Stage 1 input budget. Larger dumps are cut with a visible notice.
 */
export const MAX_WORDS = 1500;
/** Fragments shorter than this get folded into the previous quote. */
export const MIN_CHUNK_WORDS = 12;
/** Long paragraphs are split at sentence boundaries around this length. */
export const TARGET_CHUNK_WORDS = 45;

const SPEAKER_RE = /^([A-Za-z][A-Za-z0-9 .'’-]{1,30}|P\d{1,2})\s*:\s*/;
const DECORATION_RE = /^(?:[-=_*~]{3,}|#{1,6}\s.*)$/;

export interface Stage0Result {
  index: QuoteIndex;
  pii: PiiFinding[];
  /** True when the input was cut to fit the free-tier token ceiling. */
  truncated: boolean;
}

export interface Stage0Options {
  maxQuotes?: number;
  maxWords?: number;
}

function countWords(text: string): number {
  const matches = text.trim().match(/[^\s]+/g);
  return matches ? matches.length : 0;
}

function splitSentences(block: string): string[] {
  // Keep terminators with their sentence. Conservative: only split where a
  // period/question/exclamation is followed by a space and a capital or quote.
  const parts = block
    .split(/(?<=[.!?])\s+(?=["“'A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [block.trim()];
}

/** Splits an over-long paragraph into sentence groups near TARGET_CHUNK_WORDS. */
function chunkLongBlock(block: string): string[] {
  if (countWords(block) <= TARGET_CHUNK_WORDS) return [block];

  const sentences = splitSentences(block);
  const chunks: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (const sentence of sentences) {
    const words = countWords(sentence);
    if (currentWords > 0 && currentWords + words > TARGET_CHUNK_WORDS) {
      chunks.push(current.join(" "));
      current = [sentence];
      currentWords = words;
    } else {
      current.push(sentence);
      currentWords += words;
    }
  }
  if (current.length > 0) chunks.push(current.join(" "));

  return chunks;
}

function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Lowercased word shingles, used for near-duplicate detection. */
function shingles(text: string, size = 3): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < size) return new Set([words.join(" ")]);

  const out = new Set<string>();
  for (let i = 0; i <= words.length - size; i += 1) {
    out.add(words.slice(i, i + size).join(" "));
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

interface Chunk {
  speaker?: string;
  text: string;
}

function toChunks(raw: string): Chunk[] {
  const lines = normalize(raw).split("\n");
  const chunks: Chunk[] = [];
  let speaker: string | undefined;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (DECORATION_RE.test(trimmed)) {
      speaker = undefined;
      continue;
    }

    let body = trimmed.replace(/^[-*•]\s*/, "");
    const speakerMatch = body.match(SPEAKER_RE);
    let lineSpeaker = speaker;

    if (speakerMatch) {
      lineSpeaker = speakerMatch[1].trim();
      body = body.slice(speakerMatch[0].length).trim();
      if (!body) continue;
    }

    for (const chunk of chunkLongBlock(body)) {
      chunks.push({ speaker: lineSpeaker, text: chunk });
    }
  }

  // Fold very short fragments forward into their predecessor so a stray "Yes."
  // does not become its own citable quote — but never across a speaker change,
  // which would attribute one person's words to another.
  const merged: Chunk[] = [];
  for (const chunk of chunks) {
    const previous = merged[merged.length - 1];
    const sameSpeaker = !chunk.speaker || chunk.speaker === previous?.speaker;
    if (
      previous &&
      sameSpeaker &&
      countWords(chunk.text) < MIN_CHUNK_WORDS &&
      countWords(previous.text) + countWords(chunk.text) <= TARGET_CHUNK_WORDS * 2
    ) {
      previous.text = `${previous.text} ${chunk.text}`.trim();
      continue;
    }
    merged.push({ ...chunk });
  }

  return merged;
}

/**
 * Indexes raw discovery notes into immutable quotes.
 *
 * IDs are assigned in document order and never re-sorted or renumbered, so a
 * citation shown to the founder always resolves to the same text.
 */
export function indexDiscoveryNotes(
  raw: string,
  options: Stage0Options = {},
): Stage0Result {
  const maxQuotes = options.maxQuotes ?? MAX_QUOTES;
  const maxWords = options.maxWords ?? MAX_WORDS;

  const chunks = toChunks(raw ?? "");
  const pii = scanPii(raw ?? "");

  const quotes: IndexedQuote[] = [];
  const keptShingles: Set<string>[] = [];
  let wordCount = 0;
  let dropped = 0;
  let duplicates = 0;
  let dropReason: string | undefined;

  for (const chunk of chunks) {
    const words = countWords(chunk.text);

    if (quotes.length >= maxQuotes || wordCount + words > maxWords) {
      dropped += 1;
      dropReason ??=
        quotes.length >= maxQuotes
          ? `Input exceeded ${maxQuotes} quotes; the rest were omitted to stay inside free-tier token limits.`
          : `Input exceeded ${maxWords} words; the rest were omitted to stay inside free-tier token limits.`;
      continue;
    }

    const fingerprint = shingles(chunk.text);
    if (keptShingles.some((kept) => jaccard(kept, fingerprint) > 0.85)) {
      duplicates += 1;
      continue;
    }

    quotes.push({
      id: `Q-${String(quotes.length + 1).padStart(2, "0")}`,
      speaker: chunk.speaker,
      text: chunk.text,
      position: quotes.length,
      wordCount: words,
    });
    keptShingles.push(fingerprint);
    wordCount += words;
  }

  if (quotes.length === 0) {
    // Guarantee the schema invariant (min 1) with an explicit, honest marker
    // rather than letting a downstream parse explode.
    quotes.push({
      id: "Q-01",
      text: "[No usable discovery notes were found in the provided input.]",
      position: 0,
      wordCount: 10,
    });
    dropReason ??= "No quotable text found in the input.";
  }

  const index = QuoteIndexSchema.parse({
    quotes,
    wordCount,
    droppedCount: dropped,
    droppedReason: dropReason,
  });

  if (duplicates > 0) {
    index.droppedReason = `${duplicates} near-duplicate quote(s) merged. ${
      index.droppedReason ?? ""
    }`.trim();
  }

  return {
    index,
    pii,
    truncated: dropped > 0,
  };
}
