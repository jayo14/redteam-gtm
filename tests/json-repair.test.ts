import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  closeOpenStructures,
  parseWithSchema,
  removeTrailingCommas,
  repairJsonText,
  stripFences,
} from "@/lib/llm/json-repair";

const Schema = z.object({
  riskScore: z.enum(["LOW", "MEDIUM", "HIGH"]),
  tensions: z
    .array(z.object({ id: z.string(), title: z.string() }))
    .length(3),
});

const valid = {
  riskScore: "HIGH",
  tensions: [
    { id: "T-01", title: "One" },
    { id: "T-02", title: "Two" },
    { id: "T-03", title: "Three" },
  ],
};

describe("stripFences", () => {
  it("removes a json fence", () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("drops leading prose", () => {
    expect(stripFences('Here is the JSON you asked for:\n{"a":1}')).toBe(
      '{"a":1}',
    );
  });
});

describe("removeTrailingCommas", () => {
  it("removes commas before closing brackets", () => {
    expect(removeTrailingCommas('{"a":[1,2,],}')).toBe('{"a":[1,2]}');
  });
});

describe("closeOpenStructures", () => {
  it("closes a string truncated mid-value", () => {
    const { text } = closeOpenStructures('{"a":"hello');
    expect(JSON.parse(text)).toEqual({ a: "hello" });
  });

  it("closes a truncated array and object", () => {
    const { text, closed } = closeOpenStructures('{"a":[1,2');
    expect(closed).toBeGreaterThan(0);
    expect(JSON.parse(text)).toEqual({ a: [1, 2] });
  });
});

describe("repairJsonText", () => {
  it("is idempotent on valid JSON", () => {
    const once = repairJsonText(JSON.stringify(valid));
    expect(repairJsonText(once)).toBe(once);
  });

  it("fixes smart quotes", () => {
    const input = "{“riskScore”:“LOW”,“tensions”:[]}";
    expect(JSON.parse(repairJsonText(input))).toEqual({
      riskScore: "LOW",
      tensions: [],
    });
  });

  it("recovers a truncated payload", () => {
    const truncated = '{"riskScore":"HIGH","tensions":[{"id":"T-01","title":"One"},{"id":"T-02","title":"Two"';
    const repaired = repairJsonText(truncated);
    const parsed = JSON.parse(repaired) as {
      riskScore: string;
      tensions: unknown[];
    };
    expect(parsed.riskScore).toBe("HIGH");
    // Both tension objects were complete enough to salvage; only the closing
    // brackets were missing, so nothing is invented.
    expect(parsed.tensions).toHaveLength(2);
  });
});

describe("parseWithSchema", () => {
  it("accepts a clean response", () => {
    const result = parseWithSchema(JSON.stringify(valid), Schema);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tensions).toHaveLength(3);
  });

  it("accepts a fenced response", () => {
    const result = parseWithSchema(
      "```json\n" + JSON.stringify(valid) + "\n```",
      Schema,
    );
    expect(result.ok).toBe(true);
  });

  it("reports a schema mismatch with field paths instead of inventing data", () => {
    const twoTensions = { ...valid, tensions: valid.tensions.slice(0, 2) };
    const result = parseWithSchema(JSON.stringify(twoTensions), Schema);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.kind).toBe("schema");
    expect(result.issues.join(" ")).toContain("tensions");
  });

  it("reports an empty response", () => {
    const result = parseWithSchema("   ", Schema);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.kind).toBe("empty");
  });

  it("reports unparseable prose", () => {
    const result = parseWithSchema("I cannot help with that request.", Schema);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.kind).toBe("parse");
  });

  it("never returns partially coerced data on failure", () => {
    const wrongEnum = { ...valid, riskScore: "CATASTROPHIC" };
    const result = parseWithSchema(JSON.stringify(wrongEnum), Schema);
    expect(result.ok).toBe(false);
  });
});
