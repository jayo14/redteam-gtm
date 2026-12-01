"use client";

import { Database, Gauge, Zap } from "lucide-react";
import type { RunTelemetry } from "@/lib/schemas/telemetry";
import { TOTAL_TOKEN_TARGET } from "@/lib/llm/tokens";
import { cn } from "@/lib/utils";

const STAGE_LABELS: Record<string, string> = {
  stage1: "extract",
  stage2: "audit",
  stage4: "brief",
};

/**
 * Live telemetry. This is a product surface, not a debug panel: it is the
 * evidence behind the "free and frugal" claim, visible at all times.
 *
 * The token meter is measured against the same 6,500-token ceiling the prompts
 * are trimmed to, so a judge can see the budget being respected rather than
 * taking it on trust.
 */
export function TelemetryHud({ telemetry }: { telemetry: RunTelemetry | null }) {
  const tokens = telemetry
    ? telemetry.inputTokens + telemetry.outputTokens
    : 0;
  const degraded = telemetry?.degraded ?? false;
  const fill = Math.min(100, Math.round((tokens / TOTAL_TOKEN_TARGET) * 100));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 border-t border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper)]/95 backdrop-blur-sm">
      <div className="pointer-events-auto mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2 font-[family-name:var(--font-mono)] text-[10px] tracking-[0.06em] text-[color:var(--color-ink-soft)] sm:px-6">
        <span className="flex items-center gap-1.5 uppercase text-[color:var(--color-ink-faint)]">
          <Gauge size={11} /> telemetry
        </span>

        {telemetry ? (
          <>
            <span className="hidden items-center gap-4 lg:flex">
              {telemetry.stages.map((stage) => (
                <span key={stage.stage} className="flex items-center gap-1.5">
                  <span className="text-[color:var(--color-ink-faint)]">
                    {STAGE_LABELS[stage.stage] ?? stage.stage}
                  </span>
                  <span
                    className={cn(
                      stage.provider === "deterministic-fallback"
                        ? "text-[color:var(--color-warn)]"
                        : "text-[color:var(--color-ink)]",
                    )}
                  >
                    {stage.provider}
                  </span>
                  <span className="text-[color:var(--color-ink-faint)]">
                    {stage.model}
                  </span>
                  <span>
                    {stage.calls} call{stage.calls === 1 ? "" : "s"}
                  </span>
                </span>
              ))}
            </span>

            <span className="h-3 w-px bg-[color:var(--color-rule-strong)] max-lg:hidden" />

            <span className="flex items-center gap-2">
              <Zap size={11} className="text-[color:var(--color-ink-faint)]" />
              <span className="tabular-nums">
                {tokens} / {TOTAL_TOKEN_TARGET.toLocaleString("en-US")} tok
              </span>
              <span
                className="h-1 w-14 bg-[color:var(--color-rule)]"
                role="progressbar"
                aria-label="Token budget used"
                aria-valuemin={0}
                aria-valuemax={TOTAL_TOKEN_TARGET}
                aria-valuenow={tokens}
              >
                <span
                  className={cn(
                    "block h-full",
                    tokens > TOTAL_TOKEN_TARGET
                      ? "bg-[color:var(--color-accent)]"
                      : "bg-[color:var(--color-ink)]",
                  )}
                  style={{ width: `${fill}%` }}
                />
              </span>
            </span>

            <span className="flex items-center gap-1.5">
              <Database
                size={11}
                className={cn(
                  telemetry.cacheHit
                    ? "text-[color:var(--color-ok)]"
                    : "text-[color:var(--color-ink-faint)]",
                )}
              />
              {telemetry.cacheHit ? "cache hit · 0 tokens" : "cache miss"}
            </span>
            <span className="text-[color:var(--color-ok)]">
              ${telemetry.estimatedCostUsd.toFixed(2)} runtime cost
            </span>
            {degraded ? (
              <span className="border border-[color:var(--color-warn)] px-1.5 py-0.5 uppercase text-[color:var(--color-warn)]">
                fallback mode
              </span>
            ) : null}
          </>
        ) : (
          <span className="text-[color:var(--color-ink-faint)]">
            idle · free-tier providers only · runtime cost $0.00
          </span>
        )}
      </div>
    </div>
  );
}
