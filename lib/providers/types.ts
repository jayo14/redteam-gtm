import type { ProviderId } from "@/lib/schemas/telemetry";

export type ProviderErrorKind =
  | "rate_limit"
  | "auth"
  | "invalid_model"
  | "bad_request"
  | "server"
  | "network"
  | "timeout";

export class ProviderError extends Error {
  constructor(
    readonly provider: ProviderId,
    readonly kind: ProviderErrorKind,
    message: string,
    readonly model?: string,
  ) {
    super(message);
    this.name = "ProviderError";
  }

  /** Worth one more attempt on the same model. */
  get retryable(): boolean {
    return this.kind === "server" || this.kind === "network" || this.kind === "timeout";
  }

  /** The provider is out of quota; try the next provider, not the next model. */
  get exhaustsProvider(): boolean {
    return this.kind === "rate_limit" || this.kind === "auth";
  }
}

/** Which kind of model this stage wants. */
export type ModelRole = "fast" | "reasoning";

export interface LLMRequest {
  system: string;
  user: string;
  role: ModelRole;
  maxOutputTokens: number;
  temperature?: number;
}

export interface LLMResponse {
  text: string;
  provider: ProviderId;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface ProviderDescriptor {
  id: ProviderId;
  label: string;
  apiKey: string | undefined;
  models: Record<ModelRole, string[]>;
  call: (
    req: LLMRequest,
    model: string,
    signal: AbortSignal,
  ) => Promise<LLMResponse>;
}

/** Every provider failure is classified here, never inspected by string match. */
export function classifyStatus(
  provider: ProviderId,
  status: number,
  body: string,
  model: string,
): ProviderError {
  const snippet = body.slice(0, 300);

  if (status === 429) {
    return new ProviderError(
      provider,
      "rate_limit",
      `Free-tier rate limit reached. ${snippet}`,
      model,
    );
  }
  if (status === 401 || status === 403) {
    return new ProviderError(
      provider,
      "auth",
      `Key rejected or missing permission. ${snippet}`,
      model,
    );
  }
  if (status === 404) {
    return new ProviderError(
      provider,
      "invalid_model",
      `Model not available: ${model}. ${snippet}`,
      model,
    );
  }
  if (status === 400 || status === 422) {
    // Providers report a retired model as a 400 far more often than a 404.
    const looksLikeModelIssue = /model|decommission|not found|unsupported/i.test(
      body,
    );
    return new ProviderError(
      provider,
      looksLikeModelIssue ? "invalid_model" : "bad_request",
      `Request rejected. ${snippet}`,
      model,
    );
  }
  return new ProviderError(
    provider,
    "server",
    `Provider error ${status}. ${snippet}`,
    model,
  );
}
