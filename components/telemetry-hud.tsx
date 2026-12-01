"use client";

import { Database, Gauge, Zap } from "lucide-react";
import type { RunTelemetry } from "@/lib/schemas/telemetry";
import { cn } from "@/lib/utils";

const STAGE_LABELS: Record<string, string> = {
  stage1: "extract",
  stage2: "audit",
  stage4: "brief",
};

/**
 * Live telemetry. This is a product surface, not a debug panel: it is the
 * evidence behind the "free and frugal" claim, visible at all times.
 */
export function TelemetryHud({ telemetry }: { telemetry: RunTelemetry | null }) {
  const tokens = telemetry
    ? telemetry.inputTokens + telemetry.outputTokens
    : 0;
  const degraded = telemetry?.degraded ?? false;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 border-t border-[color:var(--color-rule-strong)] bg-[color:var(--color-paper)]/95 backdrop-blur-sm">
      <div className="pointer-events-auto mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1.5 px-6 py-2 font-[family-name:var(--font-mono)] text-[10px] tracking-[0.06em] text-[color:var(--color-ink-soft)]">
        <span className="flex items-center gap-1.5 uppercase text-[color:var(--color-ink-faint)]">
          <Gauge size={11} /> telemetry
        </span>

        {telemetry ? (
          <>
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
                <span>{stage.calls} call{stage.calls === 1 ? "" : "s"}</span>
                <span>
                  {stage.inputTokens + stage.outputTokens} tok
                </span>
              </span>
            ))}
            <span className="h-3 w-px bg-[color:var(--color-rule-strong)]" />
            <span className="flex items-center gap-1.5">
              <Zap size={11} className="text-[color:var(--color-ink-faint)]" />
              {tokens} tokens total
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
              {telemetry.cacheHit ? "cache hit" : "cache miss"}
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
