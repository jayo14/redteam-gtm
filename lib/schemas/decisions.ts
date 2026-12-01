import { z } from "zod";
import { Stage2ResultSchema, TensionIdSchema } from "./tensions";

/**
 * Stage 3 — the Human Judgment Checkpoint.
 *
 * This module is the ONLY place that decides whether the founder is allowed to
 * reach Stage 4. The client imports it to disable the button; the API imports
 * it to reject the request. One implementation, so they cannot drift.
 */

/** Written rationale is the anti-rubber-stamp mechanism. */
export const MIN_RATIONALE_CHARS = 20;
/** An override without an explanation is just a dismiss button. */
export const MIN_CORRECTION_CHARS = 10;

/** Selecting this instead of a generated option means "the agent misread us". */
export const OVERRIDE_AGENT = "OVERRIDE_AGENT";

export const HumanCheckpointDecisionSchema = z.object({
  tensionId: TensionIdSchema,
  /** One of the tension's option IDs, or OVERRIDE_AGENT. */
  selectedOptionId: z.string().min(1),
  founderRationale: z.string(),
  disagreedWithAgent: z.boolean(),
  /** Verbatim founder correction, forwarded into Stage 4. */
  correctionNote: z.string().max(600).optional(),
});

export type HumanCheckpointDecision = z.infer<
  typeof HumanCheckpointDecisionSchema
>;

export const CheckpointPayloadSchema = z.object({
  decisions: z.array(HumanCheckpointDecisionSchema),
});

export type CheckpointPayload = z.infer<typeof CheckpointPayloadSchema>;

export type CheckpointField =
  | "selectedOptionId"
  | "founderRationale"
  | "correctionNote";

export interface CheckpointError {
  tensionId: string;
  field: CheckpointField;
  message: string;
}

export type CheckpointValidation =
  | { ok: true; decisions: HumanCheckpointDecision[] }
  | { ok: false; errors: CheckpointError[] };

export function validateCheckpoint(
  payload: unknown,
  tensions: z.infer<typeof Stage2ResultSchema>["tensions"],
): CheckpointValidation {
  const parsed = CheckpointPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      errors: [
        {
          tensionId: "T-00",
          field: "selectedOptionId",
          message: "Malformed checkpoint payload.",
        },
      ],
    };
  }

  const { decisions } = parsed.data;
  const errors: CheckpointError[] = [];

  for (const tension of tensions) {
    const decision = decisions.find((d) => d.tensionId === tension.id);

    if (!decision) {
      errors.push({
        tensionId: tension.id,
        field: "selectedOptionId",
        message: "No stance chosen for this tension.",
      });
      continue;
    }

    const allowed = new Set([
      ...tension.options.map((o) => o.id),
      OVERRIDE_AGENT,
    ]);
    if (!allowed.has(decision.selectedOptionId)) {
      errors.push({
        tensionId: tension.id,
        field: "selectedOptionId",
        message: "Choose one of the stances presented, or override the agent.",
      });
    }

    if (decision.founderRationale.trim().length < MIN_RATIONALE_CHARS) {
      errors.push({
        tensionId: tension.id,
        field: "founderRationale",
        message: `Explain your reasoning in at least ${MIN_RATIONALE_CHARS} characters (${decision.founderRationale.trim().length} so far).`,
      });
    }

    const overriding =
      decision.selectedOptionId === OVERRIDE_AGENT ||
      decision.disagreedWithAgent;

    if (overriding) {
      const note = decision.correctionNote?.trim() ?? "";
      if (note.length < MIN_CORRECTION_CHARS) {
        errors.push({
          tensionId: tension.id,
          field: "correctionNote",
          message: `Tell the agent what it misread, in at least ${MIN_CORRECTION_CHARS} characters.`,
        });
      }
    }
  }

  const known = new Set(tensions.map((t) => t.id));
  for (const decision of decisions) {
    if (!known.has(decision.tensionId)) {
      errors.push({
        tensionId: decision.tensionId,
        field: "selectedOptionId",
        message: "Decision does not match any tension in this audit.",
      });
    }
  }

  return errors.length === 0 ? { ok: true, decisions } : { ok: false, errors };
}

export interface CheckpointProgress {
  resolved: number;
  total: number;
  canProceed: boolean;
}

/** Cheap progress read for the stepper; does not throw or allocate errors. */
export function checkpointProgress(
  decisions: HumanCheckpointDecision[],
  tensions: z.infer<typeof Stage2ResultSchema>["tensions"],
): CheckpointProgress {
  const result = validateCheckpoint({ decisions }, tensions);
  const resolvedByTension = new Map<string, boolean>();

  if (result.ok) {
    for (const t of tensions) resolvedByTension.set(t.id, true);
  } else {
    for (const t of tensions) {
      const failed = result.errors.some((e) => e.tensionId === t.id);
      const touched = decisions.some((d) => d.tensionId === t.id);
      resolvedByTension.set(t.id, touched && !failed);
    }
  }

  const resolved = tensions.filter((t) => resolvedByTension.get(t.id)).length;
  return {
    resolved,
    total: tensions.length,
    canProceed: result.ok,
  };
}
