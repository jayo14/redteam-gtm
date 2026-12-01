import { estimateTokens } from "@/lib/llm/tokens";
import type { ProviderId } from "@/lib/schemas/telemetry";
import {
  ProviderError,
  classifyStatus,
  type LLMRequest,
  type LLMResponse,
} from "./types";

/**
 * Groq and OpenRouter both expose an OpenAI-compatible chat completions API, so
 * they share one adapter. Keeping this ~60 lines is deliberate: no vendor SDK
 * in the dependency graph, nothing to audit but this file.
 */

interface OpenAICompatibleConfig {
  id: ProviderId;
  baseUrl: string;
  apiKey: string | undefined;
  /** OpenRouter wants attribution headers; Groq ignores them. */
  extraHeaders?: Record<string, string>;
}

export async function callOpenAICompatible(
  config: OpenAICompatibleConfig,
  req: LLMRequest,
  model: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<LLMResponse> {
  if (!config.apiKey) {
    throw new ProviderError(
      config.id,
      "auth",
      "No API key configured for this provider.",
      model,
    );
  }

  const started = Date.now();
  let response: Response;

  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
        ...config.extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
        temperature: req.temperature ?? 0,
        max_tokens: req.maxOutputTokens,
        response_format: { type: "json_object" },
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ProviderError(config.id, "timeout", "Request timed out.", model);
    }
    throw new ProviderError(
      config.id,
      "network",
      error instanceof Error ? error.message : "Network failure.",
      model,
    );
  }

  if (!response.ok) {
    throw classifyStatus(config.id, response.status, await response.text(), model);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const text = payload.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) {
    throw new ProviderError(
      config.id,
      "server",
      "Provider returned an empty completion.",
      model,
    );
  }

  return {
    text,
    provider: config.id,
    model,
    inputTokens: payload.usage?.prompt_tokens ?? estimateTokens(req.system + req.user),
    outputTokens: payload.usage?.completion_tokens ?? estimateTokens(text),
    latencyMs: Date.now() - started,
  };
}
