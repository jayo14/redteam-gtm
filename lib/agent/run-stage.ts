import { z } from "zod";
import { parseWithSchema, repairFeedback, type JsonFailure } from "@/lib/llm/json-repair";
import { STAGE_BUDGETS } from "@/lib/llm/tokens";
import {
  NoProviderAvailable,
  completeWithFallback,
  type RouteOptions,
} from "@/lib/providers/router";
import type { StageName, StageTelemetry } from "@/lib/schemas/telemetry";
import type { ModelRole } from "@/lib/providers/types";
import { buildRepairUser } from "./prompts";

/**
 * Shared runner for every LLM stage.
 *
 * Responsibilities, in order: ask with a bounded prompt, validate strictly,
 * allow exactly one repair round-trip, and report truthful telemetry. Anything
 * it cannot satisfy it throws, so the caller falls back to the deterministic
 * engine with a reason rather than showing the user half an answer.
 */

export class StageError extends Error {
  constructor(
    readonly stage: StageName,
    readonly detail: string,
  ) {
    super(detail);
    this.name = "StageError";
  }
}

export interface StageRun<T> {
  data: T;
  telemetry: StageTelemetry;
}

export interface StageRunOptions {
  stage: StageName;
  role: ModelRole;
  system: string;
  user: string;
  schema: z.ZodType<unknown>;
  /** Post-validation grounding check. Throw StageError to reject the payload. */
  postProcess?: (value: unknown) => void;
  route?: RouteOptions;
}

export async function runStructuredStage<T>(
  options: StageRunOptions,
): Promise<StageRun<T>> {
  const { stage, role, system, schema } = options;
  const budget = STAGE_BUDGETS[stage];

  let user = options.user;
  let calls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let latencyMs = 0;
  let repaired = false;
  let lastFailure = "";
  let fallbackReason: string | undefined;

  const startedAt = Date.now();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // A repair round-trip is a luxury; skip it once the stage has burned its
    // time budget so the caller can fall back inside the serverless limit.
    if (attempt > 0 && Date.now() - startedAt > 12_000) break;
    let routed;
    try {
      routed = await completeWithFallback(
        {
          system,
          user,
          role,
          maxOutputTokens: budget.maxOutput,
          temperature: 0,
        },
        options.route,
      );
    } catch (error) {
      if (error instanceof NoProviderAvailable) {
        throw new StageError(
          stage,
          `All providers unavailable: ${error.reasons.slice(-3).join(" | ")}`,
        );
      }
      throw new StageError(
        stage,
        error instanceof Error ? error.message : "Unknown provider failure.",
      );
    }

    calls += routed.calls;
    inputTokens += routed.inputTokens;
    outputTokens += routed.outputTokens;
    latencyMs += routed.latencyMs;
    fallbackReason ??= routed.fallbackReason;

    const parsed = parseWithSchema(routed.text, schema);
    if (parsed.ok) {
      try {
        options.postProcess?.(parsed.data);
      } catch (error) {
        lastFailure =
          error instanceof Error ? error.message : "Grounding check failed.";
        user = buildRepairUser(options.user, lastFailure);
        repaired = true;
        continue;
      }

      return {
        data: parsed.data as T,
        telemetry: {
          stage,
          provider: routed.provider,
          model: routed.model,
          calls,
          inputTokens,
          outputTokens,
          cacheHit: false,
          estimatedCostUsd: 0,
          latencyMs,
          repaired,
          fallbackReason,
        },
      };
    }

    lastFailure = repairFeedback(parsed as JsonFailure);
    user = buildRepairUser(options.user, lastFailure);
    repaired = true;
  }

  throw new StageError(stage, lastFailure || "The model could not satisfy the schema.");
}
