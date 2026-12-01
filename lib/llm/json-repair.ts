import { z } from "zod";

/**
 * Defensive JSON handling for LLM output.
 *
 * Free-tier models wrap JSON in prose, in markdown fences, in smart quotes, and
 * — under token pressure — truncate mid-array. None of that should reach the
 * user as a crash. Everything here is deterministic and cheap: repair locally
 * first, and only ask the model again if the repair genuinely cannot stand.
 */

export type JsonFailureKind = "empty" | "parse" | "schema";

export interface JsonFailure {
  ok: false;
  kind: JsonFailureKind;
  message: string;
  /** Human-readable issue list, safe to send back to the model as feedback. */
  issues: string[];
}

export type JsonResult<T> = { ok: true; data: T } | JsonFailure;

/** Removes markdown fences and any prose wrapped around the payload. */
export function stripFences(input: string): string {
  let text = input.trim();

  text = text.replace(/^```[a-zA-Z0-9_-]*\s*/m, "").replace(/```\s*$/m, "");

  // Keep from the first brace and, if there is a balanced object, to its close.
  const start = text.search(/[[{]/);
  if (start > 0) text = text.slice(start);

  return text.trim();
}

/** Normalizes characters that break JSON.parse but look like JSON to a model. */
export function normalizeQuotes(input: string): string {
  return input
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/\u00a0/g, " ");
}

/**
 * Closes strings and containers left open by truncation.
 * Returns the repaired text plus how much structural repair was needed.
 */
export function closeOpenStructures(input: string): {
  text: string;
  closed: number;
} {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (const char of input) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") stack.push("}");
    else if (char === "[") stack.push("]");
    else if (char === "}" || char === "]") stack.pop();
  }

  let text = input;
  let closed = 0;

  if (inString) {
    text += '"';
    closed += 1;
  }

  // Drop a dangling separator before closing, e.g. `[1, 2,` -> `[1, 2]`.
  text = text.replace(/,\s*$/, "");

  while (stack.length > 0) {
    text += stack.pop();
    closed += 1;
  }

  return { text, closed };
}

/** Removes trailing commas that some models emit. */
export function removeTrailingCommas(input: string): string {
  return input.replace(/,(\s*[}\]])/g, "$1");
}

/** Full local repair pass. Idempotent. */
export function repairJsonText(raw: string): string {
  const base = removeTrailingCommas(normalizeQuotes(stripFences(raw)));
  // Repair after normalization: closing structures can create new trailing
  // commas (`,]`) that only then become visible.
  const closed = closeOpenStructures(base);
  return removeTrailingCommas(closed.text) || closed.text;
}

function safeParseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * Extracts, repairs and validates a model response against a zod schema.
 *
 * Order of attempts: raw -> fence-stripped -> fully repaired. No schema-level
 * coercion: if a required field is missing we report it, we never invent it.
 */
export function parseWithSchema<T>(
  raw: string,
  schema: z.ZodType<T>,
): JsonResult<T> {
  if (!raw || raw.trim().length === 0) {
    return {
      ok: false,
      kind: "empty",
      message: "The model returned an empty response.",
      issues: ["empty response"],
    };
  }

  const attempts = [raw, stripFences(raw), repairJsonText(raw)];

  for (const candidate of attempts) {
    const parsed = safeParseJson(candidate);
    if (!parsed.ok) continue;

    const validated = schema.safeParse(parsed.value);
    if (validated.success) return { ok: true, data: validated.data };

    return {
      ok: false,
      kind: "schema",
      message: "The model's JSON did not match the required schema.",
      issues: validated.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    };
  }

  return {
    ok: false,
    kind: "parse",
    message: "The model's response was not valid JSON.",
    issues: ["response could not be parsed as JSON"],
  };
}

/** Feedback string for a single repair round-trip with the same provider. */
export function repairFeedback(failure: JsonFailure): string {
  return [
    "Your previous response was rejected.",
    failure.message,
    ...failure.issues.map((issue) => `- ${issue}`),
    "Return ONLY the JSON object. No prose. No markdown fences.",
    "Include every required field and do not truncate arrays.",
  ].join("\n");
}
