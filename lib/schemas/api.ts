import { z } from "zod";
import { Stage4ResultSchema } from "./brief";
import { CheckpointPayloadSchema } from "./decisions";
import { QuoteIndexSchema } from "./quotes";
import { Stage1ResultSchema } from "./signals";
import { Stage2ResultSchema } from "./tensions";
import { RunDiagnosticsSchema, RunTelemetrySchema } from "./telemetry";

/** Request/response contracts for the two agent endpoints. */

export const MIN_THESIS_CHARS = 20;
export const MIN_NOTES_CHARS = 80;
/** Guards against a paste that would blow the serverless body limit. */
export const MAX_NOTES_CHARS = 60_000;

export const ThesisSchema = z
  .string()
  .trim()
  .min(MIN_THESIS_CHARS, `Describe your thesis in at least ${MIN_THESIS_CHARS} characters.`)
  .max(1200, "Keep the thesis under 1,200 characters.");

export const NotesSchema = z
  .string()
  .trim()
  .min(MIN_NOTES_CHARS, `Paste at least ${MIN_NOTES_CHARS} characters of discovery notes.`)
  .max(MAX_NOTES_CHARS, "Notes are too long. Split them into batches under 60,000 characters.");

export const AuditRequestSchema = z.object({
  thesis: ThesisSchema,
  notes: NotesSchema,
});

export type AuditRequest = z.infer<typeof AuditRequestSchema>;

export const AuditResponseSchema = z.object({
  index: QuoteIndexSchema,
  stage1: Stage1ResultSchema,
  stage2: Stage2ResultSchema,
  telemetry: RunTelemetrySchema,
  diagnostics: RunDiagnosticsSchema,
});

export type AuditResponse = z.infer<typeof AuditResponseSchema>;

export const BriefRequestSchema = z.object({
  thesis: ThesisSchema,
  notes: NotesSchema,
  // The client re-posts what it received so the brief can be built without any
  // server state. Everything is re-validated against the notes server-side.
  stage1: Stage1ResultSchema,
  stage2: Stage2ResultSchema,
  decisions: CheckpointPayloadSchema,
});

export type BriefRequest = z.infer<typeof BriefRequestSchema>;

export const BriefResponseSchema = z.object({
  brief: Stage4ResultSchema,
  telemetry: RunTelemetrySchema,
  diagnostics: RunDiagnosticsSchema,
});

export type BriefResponse = z.infer<typeof BriefResponseSchema>;

export const ApiErrorSchema = z.object({
  error: z.string(),
  fieldErrors: z
    .array(
      z.object({
        tensionId: z.string().optional(),
        field: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
