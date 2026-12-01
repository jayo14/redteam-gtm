import { estimateTokens } from "@/lib/llm/tokens";
import {
  ProviderError,
  classifyStatus,
  type LLMRequest,
  type LLMResponse,
} from "./types";

/**
 * Google AI Studio (Generative Language API). Not OpenAI-shaped, so it gets its
 * own adapter. Free tier does not require a billing account.
 */

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Request body for `:generateContent`.
 *
 * Exported so the wire format is unit-testable without a network call. Two
 * deliberate constraints, both from the Gemini 2.5 -> 3.x migration:
 *
 * - No `thinkingBudget` / `thinking_budget`. Those were removed from the 3.x
 *   API and a stray one now yields a 400 that would cost us a fallback hop.
 * - No `thinkingConfig` at all. We only ever need structured JSON, so letting
 *   the model spend output tokens on reasoning would eat the per-run budget
 *   for no gain. Add `thinkingLevel` here only if a stage explicitly asks.
 */
export function buildGooglePayload(req: LLMRequest) {
  return {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: "user", parts: [{ text: req.user }] }],
    generationConfig: {
      temperature: req.temperature ?? 0,
      maxOutputTokens: req.maxOutputTokens,
      // Required: Stage 1/2/4 all parse JSON, and unconstrained output is the
      // main cause of repair round-trips (i.e. doubled token spend).
      responseMimeType: "application/json" as const,
    },
  };
}

export async function callGoogle(
  req: LLMRequest,
  model: string,
  signal: AbortSignal,
  apiKey: string | undefined = process.env.GOOGLE_AI_API_KEY,
  fetchImpl: typeof fetch = fetch,
): Promise<LLMResponse> {
  if (!apiKey) {
    throw new ProviderError(
      "google-ai-studio",
      "auth",
      "No Google AI Studio key configured.",
      model,
    );
  }

  const started = Date.now();
  let response: Response;

  try {
    response = await fetchImpl(
      `${BASE_URL}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(buildGooglePayload(req)),
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ProviderError(
        "google-ai-studio",
        "timeout",
        "Request timed out.",
        model,
      );
    }
    throw new ProviderError(
      "google-ai-studio",
      "network",
      error instanceof Error ? error.message : "Network failure.",
      model,
    );
  }

  if (!response.ok) {
    throw classifyStatus(
      "google-ai-studio",
      response.status,
      await response.text(),
      model,
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };

  const text =
    payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("") ?? "";

  if (!text.trim()) {
    throw new ProviderError(
      "google-ai-studio",
      "server",
      "Gemini returned no text (possibly blocked by a safety filter).",
      model,
    );
  }

  return {
    text,
    provider: "google-ai-studio",
    model,
    inputTokens:
      payload.usageMetadata?.promptTokenCount ?? estimateTokens(req.system + req.user),
    outputTokens:
      payload.usageMetadata?.candidatesTokenCount ?? estimateTokens(text),
    latencyMs: Date.now() - started,
  };
}
