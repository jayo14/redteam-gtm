import { describe, expect, it } from "vitest";
import { cacheKey, normalizeForHash } from "@/lib/cache";

describe("cacheKey", () => {
  it("is stable for identical inputs", async () => {
    const a = await cacheKey("audit", "thesis", "notes");
    const b = await cacheKey("audit", "thesis", "notes");
    expect(a).toBe(b);
    expect(a).toHaveLength(32);
  });

  it("changes when the stage changes", async () => {
    expect(await cacheKey("audit", "t", "n")).not.toBe(
      await cacheKey("brief", "t", "n"),
    );
  });

  it("changes when the notes change", async () => {
    expect(await cacheKey("audit", "t", "notes one")).not.toBe(
      await cacheKey("audit", "t", "notes two"),
    );
  });

  it("ignores cosmetic whitespace differences", async () => {
    const a = await cacheKey("audit", "t", normalizeForHash("a  b\n\nc"));
    const b = await cacheKey("audit", "t", normalizeForHash("a b\r\nc"));
    expect(a).toBe(b);
  });

  it("does not collide on shifted boundaries", async () => {
    // Naive concatenation would make ("ab","c") and ("a","bc") identical.
    expect(await cacheKey("audit", "ab", "c")).not.toBe(
      await cacheKey("audit", "a", "bc"),
    );
  });
});
