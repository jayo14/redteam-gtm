import { z } from "zod";
import {
  ConfidenceSchema,
  QuoteIdSchema,
  SignalCategorySchema,
  type SignalCategory,
} from "./quotes";

/** Stage 1 — Evidence & Signal Extractor output. */

export const SignalItemSchema = z.object({
  quoteId: QuoteIdSchema,
  category: SignalCategorySchema,
  /** Short paraphrase. Citations belong in `quoteId`, never inside the summary. */
  summary: z.string().min(3).max(160),
  confidence: ConfidenceSchema,
});

export type SignalItem = z.infer<typeof SignalItemSchema>;

export const Stage1ResultSchema = z.object({
  signals: z.array(SignalItemSchema).min(1),
});

export type Stage1Result = z.infer<typeof Stage1ResultSchema>;

/** Signals the verifier could not ground in the Stage 0 index. */
export const UngroundedCitationSchema = z.object({
  stage: z.enum(["stage1", "stage2", "stage4"]),
  field: z.string(),
  quoteId: z.string(),
});

export type UngroundedCitation = z.infer<typeof UngroundedCitationSchema>;

export const SIGNAL_LABELS: Record<SignalCategory, string> = {
  REAL_PAIN: "Real pain",
  WTP_SIGNAL: "Willingness to pay",
  EXISTING_WORKAROUND: "Existing workaround",
  POLITE_FLATTERY: "Polite flattery",
};
