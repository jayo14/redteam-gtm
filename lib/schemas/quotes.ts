import { z } from "zod";

/**
 * Stage 0 output contract. Quote IDs are the grounding primitive for the whole
 * pipeline: every insight the LLM produces must point at one of these, and the
 * citation verifier rejects anything that does not.
 */

/** `Q-01` … `Q-99`, then `Q-100` … for large inputs. */
export const QUOTE_ID_RE = /^Q-\d{2,3}$/;

export const QuoteIdSchema = z
  .string()
  .regex(QUOTE_ID_RE, "Quote IDs must look like Q-01");

export const SIGNAL_CATEGORIES = [
  "REAL_PAIN",
  "WTP_SIGNAL",
  "EXISTING_WORKAROUND",
  "POLITE_FLATTERY",
] as const;

export const SignalCategorySchema = z.enum(SIGNAL_CATEGORIES);

export type SignalCategory = z.infer<typeof SignalCategorySchema>;

export const CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW"] as const;

export const ConfidenceSchema = z.enum(CONFIDENCE_LEVELS);

export const IndexedQuoteSchema = z.object({
  id: QuoteIdSchema,
  speaker: z.string().max(80).optional(),
  text: z.string().min(1).max(1200),
  /** Zero-based position in the original document. Never renumbered. */
  position: z.number().int().nonnegative(),
  wordCount: z.number().int().nonnegative(),
});

export type IndexedQuote = z.infer<typeof IndexedQuoteSchema>;

export const QuoteIndexSchema = z.object({
  quotes: z.array(IndexedQuoteSchema).min(1),
  wordCount: z.number().int().nonnegative(),
  /** Quotes dropped to stay inside the free-tier token ceiling. */
  droppedCount: z.number().int().nonnegative(),
  droppedReason: z.string().optional(),
});

export type QuoteIndex = z.infer<typeof QuoteIndexSchema>;

/** Fast lookup used by the citation verifier. */
export function quoteIdSet(index: QuoteIndex): Set<string> {
  return new Set(index.quotes.map((q) => q.id));
}
