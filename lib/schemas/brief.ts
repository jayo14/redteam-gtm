import { z } from "zod";
import { QuoteIdSchema } from "./quotes";
import { TensionIdSchema } from "./tensions";

/** Stage 4 — Grounded GTM Brief. Always decision-bound. */

export const BriefObjectionSchema = z.object({
  objection: z.string().min(3).max(260),
  counterMessaging: z.string().min(3).max(320),
  /** At least one raw quote must back the objection. */
  quoteIds: z.array(QuoteIdSchema).min(1),
});

export type BriefObjection = z.infer<typeof BriefObjectionSchema>;

export const AntiRoadmapItemSchema = z.object({
  feature: z.string().min(3).max(160),
  /** Why it is deferred — normally "requested only as polite flattery". */
  why: z.string().min(3).max(240),
});

export type AntiRoadmapItem = z.infer<typeof AntiRoadmapItemSchema>;

export const DecisionLogEntrySchema = z.object({
  tensionId: TensionIdSchema,
  agentFlagged: z.string().min(3).max(280),
  humanDecided: z.string().min(3).max(280),
  rationale: z.string().max(640),
});

export type DecisionLogEntry = z.infer<typeof DecisionLogEntrySchema>;

export const Stage4ResultSchema = z.object({
  wedge: z.string().min(3).max(220),
  positioningStatement: z.string().min(10).max(700),
  topObjections: z.array(BriefObjectionSchema).length(3),
  antiRoadmap: z.array(AntiRoadmapItemSchema).max(6),
  nextQuestions: z.array(z.string().min(5).max(220)).length(5),
  /** Mirrors the checkpoint, rebuilt server-side so it cannot be forged. */
  decisionLog: z.array(DecisionLogEntrySchema),
});

export type Stage4Result = z.infer<typeof Stage4ResultSchema>;
