import { NextResponse } from "next/server";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { cacheKey, normalizeForHash, readServerCache, writeServerCache } from "@/lib/cache";
import { indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { runStage1 } from "@/lib/agent/stage1-extract";
import { runStage2 } from "@/lib/agent/stage2-audit";
import { deterministicStage1, deterministicStage2 } from "@/lib/agent/fallback-engine";
import { StageError } from "@/lib/agent/run-stage";
import {
  AuditRequestSchema,
  type AuditResponse,
} from "@/lib/schemas/api";
import {
  aggregateTelemetry,
  type RunDiagnostics,
  type StageTelemetry,
} from "@/lib/schemas/telemetry";
import type { Stage1Result } from "@/lib/schemas/signals";
import type { Stage2Result } from "@/lib/schemas/tensions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Stages 1 and 2 in a single invocation.
 *
 * Deliberately one route: one cold start, one cache write, one response. The
 * human checkpoint happens afterwards on the client, so Stage 4 lives in its
 * own endpoint where the gate can be enforced on the server.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`audit:${clientKey(request)}`);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const parsed = AuditRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Check the highlighted fields.",
        fieldErrors: parsed.error.issues.map((issue) => ({
          field: String(issue.path[0] ?? "input"),
          message: issue.message,
        })),
      },
      { status: 422 },
    );
  }

  const { thesis, notes } = parsed.data;
  const key = await cacheKey("audit", thesis, normalizeForHash(notes));

  // Best effort only: a warm lambda may still hold the previous run.
  const cached = readServerCache<AuditResponse>(key);
  if (cached) {
    return NextResponse.json({
      ...cached,
      telemetry: {
        ...cached.telemetry,
        callsCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheHit: true,
        stages: cached.telemetry.stages.map((stage) => ({
          ...stage,
          calls: 0,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: 0,
          cacheHit: true,
        })),
      },
    });
  }

  const { index, pii } = indexDiscoveryNotes(notes);
  const notes_: string[] = [];
  const stageTelemetry: StageTelemetry[] = [];

  let stage1: Stage1Result;
  let stage2: Stage2Result;

  try {
    const one = await runStage1(thesis, index);
    stage1 = one.data;
    stageTelemetry.push(one.telemetry);
    if (one.droppedQuotes > 0) {
      notes_.push(
        `${one.droppedQuotes} quote(s) were trimmed to fit the free-tier token budget.`,
      );
    }

    const two = await runStage2(thesis, index, stage1);
    stage2 = two.data;
    stageTelemetry.push(two.telemetry);
  } catch (error) {
    const reason =
      error instanceof StageError
        ? `${error.stage}: ${error.detail}`
        : error instanceof Error
          ? error.message
          : "Unknown agent failure.";

    // Uptime guarantee: a real audit rather than an error page.
    stage1 = deterministicStage1(index);
    stage2 = deterministicStage2(thesis, index, stage1);
    stageTelemetry.push(
      {
        stage: "stage1",
        provider: "deterministic-fallback",
        model: "heuristic-v1",
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheHit: false,
        estimatedCostUsd: 0,
        latencyMs: 0,
        repaired: false,
        fallbackReason: reason.slice(0, 200),
      },
      {
        stage: "stage2",
        provider: "deterministic-fallback",
        model: "heuristic-v1",
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheHit: false,
        estimatedCostUsd: 0,
        latencyMs: 0,
        repaired: false,
        fallbackReason: reason.slice(0, 200),
      },
    );
    notes_.push(
      `Free-tier providers were unavailable, so this audit was produced by the deterministic engine (0 tokens). Reason: ${reason}`,
    );
  }

  const diagnostics: RunDiagnostics = {
    droppedQuotes: index.droppedCount,
    droppedReason: index.droppedReason,
    piiFindings: pii.length,
    ungrounded: [],
    notes: notes_.slice(0, 20),
  };

  const response: AuditResponse = {
    index,
    stage1,
    stage2,
    telemetry: aggregateTelemetry(stageTelemetry),
    diagnostics,
  };

  // Only cache a fully grounded run; never cache a degraded one as if normal.
  if (!response.telemetry.degraded) writeServerCache(key, response);

  return NextResponse.json(response);
}
