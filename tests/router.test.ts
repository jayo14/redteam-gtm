import { describe, expect, it } from "vitest";
import {
  NoProviderAvailable,
  completeWithFallback,
  hasAnyProvider,
} from "@/lib/providers/router";
import {
  ProviderError,
  type LLMRequest,
  type ProviderDescriptor,
} from "@/lib/providers/types";

const req: LLMRequest = {
  system: "sys",
  user: "user",
  role: "reasoning",
  maxOutputTokens: 100,
};

function provider(
  id: ProviderDescriptor["id"],
  models: string[],
  behaviour: (model: string) => ProviderError | string,
): ProviderDescriptor {
  return {
    id,
    label: id,
    apiKey: "test-key",
    models: { fast: models, reasoning: models },
    call: async (_req, model) => {
      const outcome = behaviour(model);
      if (outcome instanceof ProviderError) throw outcome;
      return {
        text: outcome,
        provider: id,
        model,
        inputTokens: 10,
        outputTokens: 5,
        latencyMs: 3,
      };
    },
  };
}

describe("completeWithFallback", () => {
  it("uses the first provider when it works", async () => {
    const result = await completeWithFallback(req, {
      providers: [provider("groq", ["m1"], () => "ok")],
    });
    expect(result.provider).toBe("groq");
    expect(result.model).toBe("m1");
    expect(result.calls).toBe(1);
    expect(result.fallbackReason).toBeUndefined();
  });

  it("skips a provider with no key without counting a call", async () => {
    const noKey = { ...provider("groq", ["m1"], () => "ok"), apiKey: undefined };
    const result = await completeWithFallback(req, {
      providers: [noKey, provider("google-ai-studio", ["g1"], () => "gemini")],
    });
    expect(result.provider).toBe("google-ai-studio");
    expect(result.calls).toBe(1);
    expect(hasAnyProvider([noKey])).toBe(false);
  });

  it("moves to the next provider on a 429 without retrying it", async () => {
    const result = await completeWithFallback(req, {
      providers: [
        provider("groq", ["m1", "m2"], (model) => {
          throw new ProviderError("groq", "rate_limit", "429", model);
        }),
        provider("google-ai-studio", ["g1"], () => "gemini"),
      ],
    });
    expect(result.provider).toBe("google-ai-studio");
    // One attempt on groq/m1, then straight out of that provider.
    expect(result.calls).toBe(2);
    expect(result.fallbackReason).toContain("rate_limit");
  });

  it("tries the next model when a model ID is retired", async () => {
    const result = await completeWithFallback(req, {
      providers: [
        provider("groq", ["dead-model", "good-model"], (model) =>
          model === "dead-model"
            ? new ProviderError("groq", "invalid_model", "404", model)
            : "ok",
        ),
      ],
    });
    expect(result.model).toBe("good-model");
    expect(result.calls).toBe(2);
  });

  it("retries a server error once on the same model", async () => {
    let attempts = 0;
    const flaky = provider("groq", ["m1"], () => {
      attempts += 1;
      return attempts === 1
        ? new ProviderError("groq", "server", "502")
        : "recovered";
    });
    const result = await completeWithFallback(req, { providers: [flaky] });
    expect(result.text).toBe("recovered");
    expect(result.calls).toBe(2);
  });

  it("gives up with the full reason list when everything fails", async () => {
    await expect(
      completeWithFallback(req, {
        providers: [
          provider("groq", ["m1"], () => {
            throw new ProviderError("groq", "rate_limit", "429");
          }),
          provider("openrouter", ["r1"], () => {
            throw new ProviderError("openrouter", "timeout", "slow");
          }),
        ],
      }),
    ).rejects.toBeInstanceOf(NoProviderAvailable);
  });

  it("times out a hanging provider and falls through", async () => {
    const hanging: ProviderDescriptor = {
      ...provider("groq", ["m1"], () => "never"),
      call: (_req, _model, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    };

    const result = await completeWithFallback(req, {
      providers: [hanging, provider("google-ai-studio", ["g1"], () => "ok")],
      timeoutMs: 20,
    });

    expect(result.provider).toBe("google-ai-studio");
    expect(result.fallbackReason).toContain("timeout");
  });
});

describe("hasAnyProvider", () => {
  it("reports false when no key is present", () => {
    expect(
      hasAnyProvider([
        { ...provider("groq", ["m"], () => "ok"), apiKey: undefined },
        { ...provider("openrouter", ["m"], () => "ok"), apiKey: "" },
      ]),
    ).toBe(false);
  });
});
