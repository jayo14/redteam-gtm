import type { AuditResponse, BriefResponse } from "@/lib/schemas/api";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";
import { OVERRIDE_AGENT } from "@/lib/schemas/decisions";
import { confidenceShift, formatDuration, type TimeLedger } from "@/lib/ledger";

/**
 * Audit export.
 *
 * A founder's decision log is evidence of judgment. It belongs in the artefact,
 * next to the agent's claims, with the raw citation map attached — otherwise the
 * export is just another confident summary.
 */

export interface ExportInput {
  thesis: string;
  audit: AuditResponse;
  decisions: HumanCheckpointDecision[];
  brief: BriefResponse;
  elapsedMs: number | null;
  ledger?: TimeLedger | null;
  confidenceBefore?: number | null;
  confidenceAfter?: number | null;
  generatedAt?: Date;
}

function decisionEvidence(
  input: ExportInput,
  tensionId: string,
): {
  tension?: AuditResponse["stage2"]["tensions"][number];
  decision?: HumanCheckpointDecision;
} {
  return {
    tension: input.audit.stage2.tensions.find((t) => t.id === tensionId),
    decision: input.decisions.find((d) => d.tensionId === tensionId),
  };
}

export function briefToMarkdown(input: ExportInput): string {
  const { audit, brief, thesis, decisions } = input;
  const run = brief.telemetry;
  const generated = (input.generatedAt ?? new Date()).toISOString();
  const lines: string[] = [];

  lines.push("# RedTeam GTM — Grounded Brief");
  lines.push("");
  lines.push(`Generated: ${generated}`);
  lines.push(`Thesis: ${thesis}`);
  lines.push(
    `Thesis risk: ${audit.stage2.riskScore} — ${audit.stage2.riskReasoning}`,
  );
  if (run.degraded) {
    lines.push(
      "> Run mode: deterministic fallback engine (0 tokens). Free-tier providers were rate-limited or unavailable.",
    );
  }
  lines.push("");

  const shift = confidenceShift(input.confidenceBefore ?? null, input.confidenceAfter ?? null);
  if (shift || input.ledger) {
    lines.push("## Judgment and time (measured in-app)");
    if (shift) lines.push(`- Confidence that people will pay: ${shift.before}/5 before the audit, ${shift.after}/5 after.`);
    if (input.ledger) {
      lines.push(
        `- Time: ${formatDuration(input.ledger.totalMs)} total — agent compute ${formatDuration(input.ledger.agentMs)}, human judgment ${formatDuration(input.ledger.humanMs)}.`,
      );
    }
    lines.push("");
  }

  lines.push("## Target wedge");
  lines.push(brief.brief.wedge);
  lines.push("");
  lines.push("## Positioning statement");
  lines.push(brief.brief.positioningStatement);
  lines.push("");

  lines.push("## Top 3 verified objections");
  brief.brief.topObjections.forEach((objection, i) => {
    lines.push("");
    lines.push(`### ${i + 1}. ${objection.objection}`);
    lines.push(`**Counter:** ${objection.counterMessaging}`);
    lines.push(
      `**Evidence:** ${objection.quoteIds.map((id) => `[${id}]`).join(" ")}`,
    );
  });
  lines.push("");

  lines.push("## Do-not-build-yet (anti-roadmap)");
  brief.brief.antiRoadmap.forEach((item) => {
    lines.push(`- **${item.feature}** — ${item.why}`);
  });
  lines.push("");

  lines.push("## Next 5 discovery questions");
  brief.brief.nextQuestions.forEach((question, i) => {
    lines.push(`${i + 1}. ${question}`);
  });
  lines.push("");

  lines.push("## Founder decision log");
  lines.push("");
  lines.push("| Tension | Agent flagged | Human decided | Rationale |");
  lines.push("| :--- | :--- | :--- | :--- |");
  brief.brief.decisionLog.forEach((entry) => {
    const cell = (value: string) => value.replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(
      `| ${entry.tensionId} | ${cell(entry.agentFlagged)} | ${cell(entry.humanDecided)} | ${cell(entry.rationale)} |`,
    );
  });
  lines.push("");

  const overrides = decisions.filter(
    (d) =>
      d.selectedOptionId === OVERRIDE_AGENT || d.disagreedWithAgent,
  );
  if (overrides.length > 0) {
    lines.push("### Where the founder overrode the agent");
    overrides.forEach((override) => {
      const { tension } = decisionEvidence(input, override.tensionId);
      lines.push(
        `- **${override.tensionId}** (${tension?.title ?? "unknown"}): "${override.correctionNote ?? ""}"`,
      );
    });
    lines.push("");
  }

  lines.push("## Evidence map");
  lines.push(`Indexed quotes: ${audit.index.quotes.length}`);
  if (audit.diagnostics.droppedReason) {
    lines.push(`> ${audit.diagnostics.droppedReason}`);
  }
  lines.push("");
  audit.index.quotes.forEach((quote) => {
    lines.push(
      `- **${quote.id}**${quote.speaker ? ` (${quote.speaker})` : ""}: ${quote.text}`,
    );
  });
  lines.push("");

  lines.push("## Telemetry");
  lines.push("| Stage | Provider | Model | Calls | In | Out | Cache |");
  lines.push("| :--- | :--- | :--- | ---: | ---: | ---: | :--- |");
  run.stages.forEach((stage) => {
    lines.push(
      `| ${stage.stage} | ${stage.provider} | ${stage.model} | ${stage.calls} | ${stage.inputTokens} | ${stage.outputTokens} | ${stage.cacheHit ? "hit" : "miss"} |`,
    );
  });
  lines.push("");
  lines.push(
    `Total: ${run.inputTokens + run.outputTokens} tokens across ${run.callsCount} call(s) · runtime cost $${run.estimatedCostUsd.toFixed(2)}`,
  );
  if (input.elapsedMs) {
    lines.push(
      `Wall clock: ${Math.round(input.elapsedMs / 1000)}s including human judgment time.`,
    );
  }
  lines.push("");

  if (audit.diagnostics.ungrounded.length > 0) {
    lines.push("## Grounding warnings");
    audit.diagnostics.ungrounded.forEach((issue) => {
      lines.push(
        `- ${issue.stage} · ${issue.field}: citation ${issue.quoteId} does not exist and was removed.`,
      );
    });
    lines.push("");
  }

  lines.push("---");
  lines.push(
    "Generated by RedTeam GTM. Synthetic or anonymized data only. Free-tier models may log prompts; review before pasting customer PII.",
  );

  return lines.join("\n");
}

export function briefToJson(input: ExportInput): string {
  return JSON.stringify(
    {
      product: "RedTeam GTM",
      generatedAt: (input.generatedAt ?? new Date()).toISOString(),
      thesis: input.thesis,
      elapsedMs: input.elapsedMs,
      timeLedger: input.ledger ?? null,
      confidence: {
        before: input.confidenceBefore ?? null,
        after: input.confidenceAfter ?? null,
      },
      audit: {
        riskScore: input.audit.stage2.riskScore,
        riskReasoning: input.audit.stage2.riskReasoning,
        selectionBiasWarning: input.audit.stage2.selectionBiasWarning,
        biasAlerts: input.audit.stage2.biasAlerts,
        tensions: input.audit.stage2.tensions,
        signals: input.audit.stage1.signals,
      },
      humanCheckpoint: input.decisions,
      brief: input.brief.brief,
      citationMap: input.audit.index.quotes,
      telemetry: input.brief.telemetry,
      diagnostics: input.brief.diagnostics,
    },
    null,
    2,
  );
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function exportFilename(extension: "md" | "json", date = new Date()) {
  const stamp = date.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return `redteam-gtm-${stamp}.${extension}`;
}
