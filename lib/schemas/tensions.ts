import { z } from "zod";
import { QuoteIdSchema } from "./quotes";

/** Stage 2 — Devil's Advocate & Contradiction Auditor output. */

export const TENSION_ID_RE = /^T-\d{2}$/;

export const TensionIdSchema = z
  .string()
  .regex(TENSION_ID_RE, "Tension IDs must look like T-01");

export const TensionOptionSchema = z.object({
  id: z.string().min(1).max(4),
  label: z.string().min(2).max(90),
  tradeoff: z.string().min(2).max(180),
});

export type TensionOption = z.infer<typeof TensionOptionSchema>;

export const StrategicTensionSchema = z.object({
  id: TensionIdSchema,
  title: z.string().min(3).max(90),
  /** What the founder's thesis assumes to be true. */
  founderAssumption: z.string().min(3).max(280),
  /** Why the evidence may not support that assumption. */
  disconfirmingEvidence: z.string().min(3).max(320),
  supportingQuoteIds: z.array(QuoteIdSchema).min(1),
  contradictingQuoteIds: z.array(QuoteIdSchema).min(1),
  /** 2 or 3 strategic stances. Deliberately not more — this is a forced call. */
  options: z.array(TensionOptionSchema).min(2).max(3),
});

export type StrategicTension = z.infer<typeof StrategicTensionSchema>;

export const BIAS_ALERT_TYPES = [
  "CONFIRMATION_BIAS",
  "SWITCHING_FRICTION",
  "SEGMENT_CONTRADICTION",
] as const;

export const BiasAlertSchema = z.object({
  type: z.enum(BIAS_ALERT_TYPES),
  claim: z.string().min(3).max(220),
  quoteIds: z.array(QuoteIdSchema).min(1),
});

export type BiasAlert = z.infer<typeof BiasAlertSchema>;
export type BiasAlertType = (typeof BIAS_ALERT_TYPES)[number];

export const RISK_SCORES = ["LOW", "MEDIUM", "HIGH"] as const;

export const ThesisRiskSchema = z.enum(RISK_SCORES);

export type ThesisRisk = z.infer<typeof ThesisRiskSchema>;

export const Stage2ResultSchema = z.object({
  riskScore: ThesisRiskSchema,
  riskReasoning: z.string().min(3).max(400),
  biasAlerts: z.array(BiasAlertSchema).max(8),
  /** True when the input has too little disconfirming signal to trust. */
  selectionBiasWarning: z.boolean(),
  /** Exactly three. The human checkpoint is designed around that count. */
  tensions: z.array(StrategicTensionSchema).length(3),
});

export type Stage2Result = z.infer<typeof Stage2ResultSchema>;

export const BIAS_ALERT_LABELS: Record<BiasAlertType, string> = {
  CONFIRMATION_BIAS: "Confirmation bias",
  SWITCHING_FRICTION: "Switching friction",
  SEGMENT_CONTRADICTION: "Segment contradiction",
};
