import { describe, expect, it } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { buildGooglePayload } from "@/lib/providers/google";
import { defaultProviders } from "@/lib/providers/router";
import { ProviderError, classifyStatus } from "@/lib/providers/types";

function google(env: Record<string, string | undefined> = {}) {
  const provider = defaultProviders(env as NodeJS.ProcessEnv).find(
    (candidate) => candidate.id === "google-ai-studio",
  );
  if (!provider) throw new Error("google provider missing from chain");
  return provider;
}

describe("google ai studio defaults", () => {
  it("never ships a retired 2.5-era model ID", () => {
    const ids = [
      ...google().models.fast,
      ...google().models.reasoning,
    ];
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).not.toMatch(/^gemini-2\./);
  });

  it("leads reasoning with gemini-3.8-flash and fast with the lite model", () => {
    const provider = google();
    expect(provider.models.reasoning[0]).toBe("gemini-3.8-flash");
    expect(provider.models.fast[0]).toBe("gemini-3.5-flash-lite");
    // Each role still has a second candidate for the 429 cascade.
    expect(provider.models.reasoning).toContain("gemini-3.5-flash-lite");
    expect(provider.models.fast).toContain("gemini-3.8-flash");
  });

  it("lets GOOGLE_MODEL win without dropping the defaults", () => {
    const provider = google({ GOOGLE_MODEL: "gemini-3.5-flash-lite" });
    expect(provider.models.reasoning[0]).toBe("gemini-3.5-flash-lite");
    expect(provider.models.reasoning).toContain("gemini-3.8-flash");
  });

  it("accepts a comma-separated override list", () => {
    const provider = google({ GOOGLE_MODEL: "custom-a, custom-b" });
    expect(provider.models.fast.slice(0, 2)).toEqual(["custom-a", "custom-b"]);
  });
});

describe("buildGooglePayload", () => {
  const payload = buildGooglePayload({
    system: "sys",
    user: "user",
    role: "reasoning",
    maxOutputTokens: 400,
  });

  it("asks for structured JSON output", () => {
    expect(payload.generationConfig.responseMimeType).toBe("application/json");
    expect(payload.generationConfig.maxOutputTokens).toBe(400);
  });

  it("omits every removed or budget-eating thinking parameter", () => {
    const serialised = JSON.stringify(payload);
    expect(serialised).not.toMatch(/thinkingBudget/i);
    expect(serialised).not.toMatch(/thinking_budget/i);
    expect(serialised).not.toMatch(/thinkingConfig/i);
    expect(serialised).not.toMatch(/thinkingLevel/i);
  });
});

describe("google error classification", () => {
  it("treats RESOURCE_EXHAUSTED as a provider-level quota stop", () => {
    const error = classifyStatus(
      "google-ai-studio",
      429,
      '{"error":{"status":"RESOURCE_EXHAUSTED","message":"quota"}}',
      "gemini-3.8-flash",
    );
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.kind).toBe("rate_limit");
    expect(error.exhaustsProvider).toBe(true);
    expect(error.retryable).toBe(false);
  });
});

describe("health endpoint", () => {
  it("reports the chain and burns zero tokens", async () => {
    const response = await health();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      tokensBurned: number;
      estimatedCostUsd: number;
      providerChain: string[];
      providers: Array<{ id: string; models: Record<string, string[]> }>;
    };
    expect(body.ok).toBe(true);
    expect(body.tokensBurned).toBe(0);
    expect(body.estimatedCostUsd).toBe(0);
    expect(Array.isArray(body.providerChain)).toBe(true);
    const googleModels = body.providers.find(
      (provider) => provider.id === "google-ai-studio",
    )?.models;
    expect(googleModels?.reasoning[0]).toBe("gemini-3.8-flash");
  });
});
