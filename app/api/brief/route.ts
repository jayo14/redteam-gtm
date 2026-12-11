import { NextResponse } from "next/server";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { verifyStage1, verifyStage2 } from "@/lib/agent/citations";
import {
  buildDecisionLog,
  deterministicStage4,
} from "@/lib/agent/fallback-engine";
import { StageError } from "@/lib/agent/run-stage";
import { indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { runStage4 } from "@/lib/agent/stage4-brief";
import { validateCheckpoint } from "@/lib/schemas/decisions";
import { BriefRequestSchema, type BriefResponse } from "@/lib/schemas/api";
import { aggregateTelemetry, type RunDiagnostics } from "@/lib/schemas/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Stage 4 — Grounded GTM Brief.
 *
 * The hard gate lives here as well as in the UI. A request that has not
 * resolved all three tensions with a written rationale is rejected with 422,
 * no matter how it was constructed. Nothing about this endpoint trusts the
 * client: the quote index is re-derived from the notes, every citation is
 * re-verified, and the decision log is rebuilt from the founder's own words.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`brief:${clientKey(request)}`);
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

  const parsed = BriefRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "The audit payload is incomplete.",
        fieldErrors: parsed.error.issues.map((issue) => ({
          field: String(issue.path.join(".") || "input"),
          message: issue.message,
        })),
      },
      { status: 422 },
    );
  }

  const { thesis, notes, stage2, decisions } = parsed.data;

  // Re-derive grounding from the raw notes; never trust posted IDs.
  const { index, pii } = indexDiscoveryNotes(notes);
  const allowed = new Set(index.quotes.map((q) => q.id));

  const grounding = verifyStage1(parsed.data.stage1, allowed);
  const audit = verifyStage2(stage2, allowed);

  const gate = validateCheckpoint({ decisions: decisions.decisions }, audit.value.tensions);
  if (!gate.ok) {
    return NextResponse.json(
      {
        error: "Resolve all three strategic tensions before generating the brief.",
        fieldErrors: gate.errors,
      },
      { status: 422 },
    );
  }

  const notes_: string[] = [];
  const diagnostics: RunDiagnostics = {
    droppedQuotes: index.droppedCount,
    droppedReason: index.droppedReason,
    piiFindings: pii.length,
    ungrounded: [...grounding.ungrounded, ...audit.ungrounded],
    notes: notes_,
  };

  try {
    const result = await runStage4(
      thesis,
      index,
      grounding.value,
      audit.value,
      gate.decisions,
    );

    const response: BriefResponse = {
      brief: result.data,
      telemetry: aggregateTelemetry([result.telemetry]),
      diagnostics,
    };
    return NextResponse.json(response);
  } catch (error) {
    const reason =
      error instanceof StageError
        ? `${error.stage}: ${error.detail}`
        : error instanceof Error
          ? error.message
          : "Unknown agent failure.";

    notes_.push(
      `Free-tier providers were unavailable, so this brief was produced by the deterministic engine (0 tokens). Reason: ${reason}`,
    );

    const brief = deterministicStage4(
      thesis,
      index,
      grounding.value,
      audit.value.tensions,
      gate.decisions,
    );

    const response: BriefResponse = {
      brief: { ...brief, decisionLog: buildDecisionLog(audit.value.tensions, gate.decisions) },
      telemetry: aggregateTelemetry([
        {
          stage: "stage4",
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
      ]),
      diagnostics,
    };

    return NextResponse.json(response);
  }
}
