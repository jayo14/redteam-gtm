import type { ProviderId } from "@/lib/schemas/telemetry";
import { callGoogle } from "./google";
import { callOpenAICompatible } from "./openai-compatible";
import {
  ProviderError,
  type LLMRequest,
  type LLMResponse,
  type ModelRole,
  type ProviderDescriptor,
} from "./types";

/**
 * The fallback state machine.
 *
 * Groq -> Google AI Studio -> OpenRouter. Per provider we walk a list of model
 * candidates, because a retired model ID is the single most common free-tier
 * breakage and must cost one hop, not the whole run.
 *
 * If every provider fails, this throws NoProviderAvailable; the caller then
 * switches to the deterministic engine rather than showing the judge an error.
 */

export const PROVIDER_TIMEOUT_MS = 12_000;
export const MAX_ATTEMPTS_PER_MODEL = 2;
/**
 * Wall-clock budget for one routed completion across ALL providers and models.
 * Without it, a slow chain (3 providers x 2 models x 2 attempts x 12s) outlives
 * the serverless limit and the judge sees a platform timeout instead of the
 * deterministic fallback.
 */
export const ROUTE_DEADLINE_MS = 10_000;

export interface RouteResult extends LLMResponse {
  /** How many HTTP attempts this stage cost (including failed ones). */
  calls: number;
  /** Why we are not on the primary provider, for the telemetry HUD. */
  fallbackReason?: string;
}

export class NoProviderAvailable extends Error {
  constructor(readonly reasons: string[]) {
    super("No free-tier provider returned a usable response.");
    this.name = "NoProviderAvailable";
  }
}

function modelList(envValue: string | undefined, defaults: string[]): string[] {
  const configured =
    envValue
      ?.split(",")
      .map((value) => value.trim())
      .filter(Boolean) ?? [];
  return [...new Set([...configured, ...defaults])];
}

/** Provider chain in priority order. Unconfigured providers are skipped. */
export function defaultProviders(
  env: NodeJS.ProcessEnv = process.env,
): ProviderDescriptor[] {
  const openRouterHeaders = {
    // OpenRouter asks for attribution on free models.
    "HTTP-Referer": "https://github.com/redteam-gtm",
    "X-Title": "RedTeam GTM",
  };

  return [
    {
      id: "groq",
      label: "Groq Cloud (free)",
      apiKey: env.GROQ_API_KEY,
      models: {
        fast: modelList(env.GROQ_MODEL, [
          "openai/gpt-oss-20b",
          "llama-3.1-8b-instant",
        ]),
        reasoning: modelList(env.GROQ_MODEL, [
          "openai/gpt-oss-120b",
          "llama-3.3-70b-versatile",
        ]),
      },
      call: (req, model, signal) =>
        callOpenAICompatible(
          {
            id: "groq",
            baseUrl: "https://api.groq.com/openai/v1",
            apiKey: env.GROQ_API_KEY,
          },
          req,
          model,
          signal,
        ),
    },
    {
      id: "google-ai-studio",
      label: "Google AI Studio (free)",
      apiKey: env.GOOGLE_AI_API_KEY,
      // Gemini 2.5-era IDs were retired on 1 Dec 2026 and now auto-route to a
      // different model, so a fresh free-tier key would 404 or silently change
      // behaviour. Pin the 3.x generation instead: reasoning gets the stronger
      // Flash, fast extraction gets the Lite model that absorbs 429 cascades.
      models: {
        fast: modelList(env.GOOGLE_MODEL, [
          "gemini-3.5-flash-lite",
          "gemini-3.8-flash",
        ]),
        reasoning: modelList(env.GOOGLE_MODEL, [
          "gemini-3.8-flash",
          "gemini-3.5-flash-lite",
        ]),
      },
      call: (req, model, signal) =>
        callGoogle(req, model, signal, env.GOOGLE_AI_API_KEY),
    },
    {
      id: "openrouter",
      label: "OpenRouter (free router)",
      apiKey: env.OPENROUTER_API_KEY,
      models: {
        fast: modelList(env.OPENROUTER_MODEL, [
          "meta-llama/llama-3.3-70b-instruct:free",
        ]),
        reasoning: modelList(env.OPENROUTER_MODEL, [
          "deepseek/deepseek-r1:free",
          "meta-llama/llama-3.3-70b-instruct:free",
        ]),
      },
      call: (req, model, signal) =>
        callOpenAICompatible(
          {
            id: "openrouter",
            baseUrl: "https://openrouter.ai/api/v1",
            apiKey: env.OPENROUTER_API_KEY,
            extraHeaders: openRouterHeaders,
          },
          req,
          model,
          signal,
        ),
    },
  ];
}

export interface RouteOptions {
  timeoutMs?: number;
  /** Total wall-clock budget for the whole provider chain. */
  deadlineMs?: number;
  providers?: ProviderDescriptor[];
}

function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  provider: ProviderId,
  model: string,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return run(controller.signal)
    .catch((error: unknown) => {
      if (error instanceof ProviderError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new ProviderError(provider, "timeout", "Request timed out.", model);
      }
      throw new ProviderError(
        provider,
        "network",
        error instanceof Error ? error.message : "Network failure.",
        model,
      );
    })
    .finally(() => clearTimeout(timer));
}

export async function completeWithFallback(
  req: LLMRequest,
  options: RouteOptions = {},
): Promise<RouteResult> {
  const providers = options.providers ?? defaultProviders();
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  const reasons: string[] = [];
  const startedAt = Date.now();
  const deadlineMs = options.deadlineMs ?? ROUTE_DEADLINE_MS;
  let calls = 0;

  for (const provider of providers) {
    if (!provider.apiKey) {
      reasons.push(`${provider.id}: no key configured`);
      continue;
    }

    const models = provider.models[req.role] ?? [];
    let providerExhausted = false;

    for (const model of models) {
      if (providerExhausted) break;

      for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
        const remaining = deadlineMs - (Date.now() - startedAt);
        if (remaining < 1_000) {
          reasons.push("deadline: route budget exhausted");
          throw new NoProviderAvailable(reasons);
        }
        calls += 1;
        try {
          const response = await withTimeout(
            (signal) => provider.call(req, model, signal),
            Math.min(timeoutMs, remaining),
            provider.id,
            model,
          );

          return {
            ...response,
            calls,
            fallbackReason:
              reasons.length > 0 ? reasons.slice(-3).join(" | ") : undefined,
          };
        } catch (error) {
          const failure =
            error instanceof ProviderError
              ? error
              : new ProviderError(
                  provider.id,
                  "network",
                  error instanceof Error ? error.message : "Unknown failure.",
                  model,
                );

          const canRetry =
            attempt < MAX_ATTEMPTS_PER_MODEL && failure.retryable;

          if (canRetry) {
            reasons.push(`${provider.id}/${model}: ${failure.kind}, retrying`);
            continue;
          }

          reasons.push(`${provider.id}/${model}: ${failure.kind}`);
          // Out of quota or key rejected: no other model on this provider will
          // do better, so move to the next provider immediately.
          if (failure.exhaustsProvider) providerExhausted = true;
          break;
        }
      }
    }
  }

  throw new NoProviderAvailable(reasons);
}

/** True when at least one provider could serve a request right now. */
export function hasAnyProvider(
  providers: ProviderDescriptor[] = defaultProviders(),
): boolean {
  return providers.some((provider) => Boolean(provider.apiKey));
}

export type { ModelRole };
