#!/usr/bin/env node
/**
 * Pre-demo verification for RedTeam GTM.
 *
 * One command, every HETIC compliance gate:
 *   1. no secrets in the tracked tree
 *   2. the health endpoint answers and burns zero tokens
 *   3. a full audit is grounded, exactly three tensions, $0.00
 *   4. the human-judgment gate rejects an unfinished checkpoint (422) and
 *      preserves the founder's verbatim rationale through an override
 *   5. the whole run stays under the 6,500-token ceiling
 *
 * Usage: pnpm verify:demo            (against http://localhost:3000)
 *        BASE_URL=https://... pnpm verify:demo
 *
 * Exits non-zero on the first failed gate, so it can gate a deploy.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type {
  AuditResponse,
  BriefRequest,
  BriefResponse,
} from "../lib/schemas/api";
import { SAMPLE_DATASETS } from "../data/samples";
import {
  MIN_RATIONALE_CHARS,
  OVERRIDE_AGENT,
  type HumanCheckpointDecision,
} from "../lib/schemas/decisions";
import type { RunTelemetry, StageTelemetry } from "../lib/schemas/telemetry";
import { TOTAL_TOKEN_TARGET } from "../lib/llm/tokens";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
const REQUEST_TIMEOUT_MS = 90_000;

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

let checksRun = 0;

function pass(label: string, detail?: string) {
  checksRun += 1;
  console.log(`  \u2713 ${label}${detail ? ` — ${detail}` : ""}`);
}

function info(label: string, detail: string) {
  console.log(`    ${label}: ${detail}`);
}

function fail(label: string, detail: string): never {
  console.error(`  \u2717 ${label} — ${detail}`);
  throw new VerificationError(`${label}: ${detail}`);
}

class VerificationError extends Error {}

function section(title: string) {
  console.log(`\n${title}`);
}

function expect(condition: unknown, label: string, detail = "failed") {
  if (!condition) fail(label, detail);
  pass(label);
}

// ---------------------------------------------------------------------------
// Gate 1 — secret leak scan
// ---------------------------------------------------------------------------

/**
 * Patterns are assembled from fragments on purpose: writing the literal key
 * prefixes here would make this file match its own scan. The tracked tree is
 * the thing under test, and a verifier that cannot scan itself is worthless.
 */
const SECRET_PATTERNS = [
  { label: "Groq API key", re: new RegExp(["gs", "k_", "[A-Za-z0-9]{16,}"].join("")) },
  { label: "Google API key", re: new RegExp(["A", "Iza", "[0-9A-Za-z_-]{20,}"].join("")) },
  { label: "OpenRouter key", re: new RegExp(["sk", "-or-", "[A-Za-z0-9]{16,}"].join("")) },
  { label: "private key block", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

function scanForSecrets() {
  const tracked = execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);

  if (tracked.length === 0) fail("tracked files", "git ls-files returned nothing");

  const envFiles = tracked.filter((path) => /(^|\/)\.env\.local$/.test(path));
  if (envFiles.length > 0) {
    fail("no .env.local is tracked", envFiles.join(", "));
  }

  let scanned = 0;
  for (const path of tracked) {
    let contents: string;
    try {
      contents = readFileSync(path, "utf8");
    } catch {
      // Unreadable/binary tracked file: nothing to leak as text.
      continue;
    }
    if (contents.includes("\0")) continue;
    scanned += 1;

    for (const pattern of SECRET_PATTERNS) {
      const match = contents.match(pattern.re);
      if (match) {
        fail(
          `no ${pattern.label} in ${path}`,
          `matched "${match[0].slice(0, 12)}…" — rotate the key and remove it`,
        );
      }
    }
  }

  pass("no secrets in tracked files", `${scanned} text files scanned`);
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: T }> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    fail(
      `${init?.method ?? "GET"} ${path}`,
      error instanceof Error
        ? `${error.message}. Is the server running at ${BASE_URL}?`
        : "request failed",
    );
  }

  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) as T };
  } catch {
    return fail(
      `${init?.method ?? "GET"} ${path}`,
      `expected JSON, got: ${text.slice(0, 160)}`,
    );
  }
}

interface HealthBody {
  ok: boolean;
  mode: string;
  primaryProvider: string | null;
  providerChain: string[];
  tokensBurned: number;
  estimatedCostUsd: number;
  fallbackEngine: string;
  providers: Array<{
    id: string;
    label: string;
    configured: boolean;
    models: Record<string, string[]>;
  }>;
}

async function checkHealth(): Promise<HealthBody> {
  const { status, body } = await request<HealthBody>("/api/health");

  expect(status === 200, "health responds 200", `HTTP ${status}`);
  expect(body.ok === true, "health reports ok");
  expect(
    body.tokensBurned === 0,
    "probing health burned 0 tokens",
    `${body.tokensBurned} tokens`,
  );

  info("mode", body.mode);
  info("primary provider", body.primaryProvider ?? "none (deterministic only)");
  info("chain", body.providerChain.join(" → ") || "none");
  info("fallback engine", body.fallbackEngine);

  for (const provider of body.providers) {
    const roles = Object.entries(provider.models)
      .map(([role, ids]) => `${role}=${ids.join(", ")}`)
      .join(" | ");
    info(
      `${provider.id}${provider.configured ? "" : " (no key)"}`,
      roles,
    );
  }

  if (body.mode === "deterministic-only") {
    console.log(
      "    note: no provider keys present — this run proves the offline path, not the live path.",
    );
  }

  return body;
}

// ---------------------------------------------------------------------------
// Gate 3 — end-to-end audit
// ---------------------------------------------------------------------------

function citedIds(audit: AuditResponse): string[] {
  const ids = new Set<string>();
  for (const signal of audit.stage1.signals) ids.add(signal.quoteId);
  for (const alert of audit.stage2.biasAlerts) {
    for (const id of alert.quoteIds) ids.add(id);
  }
  for (const tension of audit.stage2.tensions) {
    for (const id of tension.supportingQuoteIds) ids.add(id);
    for (const id of tension.contradictingQuoteIds) ids.add(id);
  }
  return [...ids];
}

async function runAudit(
  thesis: string,
  notes: string,
  label: string,
): Promise<AuditResponse> {
  const { status, body } = await request<AuditResponse>("/api/audit", {
    method: "POST",
    body: JSON.stringify({ thesis, notes }),
  });

  expect(status === 200, `${label}: audit responds 200`, `HTTP ${status}`);

  const indexIds = new Set(body.index.quotes.map((quote) => quote.id));
  const dangling = citedIds(body).filter((id) => !indexIds.has(id));
  expect(
    dangling.length === 0,
    `${label}: every citation exists in the Stage 0 index`,
    dangling.join(", "),
  );

  expect(
    body.stage2.tensions.length === 3,
    `${label}: exactly 3 strategic tensions`,
    `${body.stage2.tensions.length} returned`,
  );

  expect(
    body.telemetry.estimatedCostUsd === 0,
    `${label}: runtime cost is $0.00`,
  );

  info(
    "quotes / signals",
    `${body.index.quotes.length} quotes, ${body.stage1.signals.length} signals, risk ${body.stage2.riskScore}`,
  );
  info(
    "provider chain used",
    body.telemetry.stages
      .map((stage) => `${stage.stage}=${stage.provider}/${stage.model}`)
      .join(" → ") || "cached",
  );

  return body;
}

// ---------------------------------------------------------------------------
// Gate 4 — hard gate + override
// ---------------------------------------------------------------------------

function decisionsFor(audit: AuditResponse): HumanCheckpointDecision[] {
  return audit.stage2.tensions.map((tension, index) => ({
    tensionId: tension.id,
    selectedOptionId: tension.options[0]?.id ?? "",
    founderRationale:
      index === 0
        ? "" // filled by the caller for the negative check
        : `Verification run ${index + 1}: the evidence supports this stance for now.`,
    disagreedWithAgent: false,
  }));
}

async function checkGateRejectsUnfinished(audit: AuditResponse) {
  const decisions = decisionsFor(audit).map((decision, index) =>
    index === 0
      ? { ...decision, founderRationale: "x".repeat(MIN_RATIONALE_CHARS - 1) }
      : decision,
  );

  const payload: BriefRequest = {
    thesis: SAMPLE_DATASETS[0].thesis,
    notes: SAMPLE_DATASETS[0].notes,
    stage1: audit.stage1,
    stage2: audit.stage2,
    decisions: { decisions },
  };

  const { status, body } = await request<{
    error?: string;
    fieldErrors?: Array<{ tensionId?: string; field: string; message: string }>;
  }>("/api/brief", { method: "POST", body: JSON.stringify(payload) });

  expect(status === 422, "gate rejects a 19-character rationale with 422", `HTTP ${status}`);

  const targetId = audit.stage2.tensions[0].id;
  const match = body.fieldErrors?.find(
    (issue) =>
      issue.tensionId === targetId && issue.field === "founderRationale",
  );
  expect(
    Boolean(match),
    `gate names ${targetId}.founderRationale`,
    JSON.stringify(body.fieldErrors ?? body.error ?? null).slice(0, 200),
  );
  info("error message", match?.message ?? "(none)");
}

async function checkOverrideIsPreserved(
  audit: AuditResponse,
): Promise<BriefResponse> {
  const marker = `VERIFY-DEMO OVERRIDE ${new Date().toISOString()}`;
  const overrideDecision: HumanCheckpointDecision = {
    tensionId: audit.stage2.tensions[2].id,
    selectedOptionId: OVERRIDE_AGENT,
    disagreedWithAgent: true,
    correctionNote:
      "VERIFY-DEMO: the quote came from a different cohort; the department already pays for a tool.",
    founderRationale: `${marker} — the agent read this cohort as greenfield.`,
  };

  const decisions: HumanCheckpointDecision[] = audit.stage2.tensions.map(
    (tension, index) =>
      index === 2
        ? overrideDecision
        : {
            tensionId: tension.id,
            selectedOptionId: tension.options[0]?.id ?? "",
            disagreedWithAgent: false,
            founderRationale: `Verification run ${index + 1}: the evidence supports this stance for now.`,
          },
  );

  const payload: BriefRequest = {
    thesis: SAMPLE_DATASETS[0].thesis,
    notes: SAMPLE_DATASETS[0].notes,
    stage1: audit.stage1,
    stage2: audit.stage2,
    decisions: { decisions },
  };

  const { status, body } = await request<BriefResponse>("/api/brief", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  expect(status === 200, "gate accepts a complete checkpoint with an override", `HTTP ${status}`);

  const entry = body.brief.decisionLog.find(
    (item) => item.tensionId === overrideDecision.tensionId,
  );
  expect(Boolean(entry), `decision log contains ${overrideDecision.tensionId}`);

  expect(
    entry?.rationale === overrideDecision.founderRationale,
    "founder rationale is preserved verbatim",
    entry
      ? `stored "${entry.rationale.slice(0, 60)}…" vs sent "${overrideDecision.founderRationale.slice(0, 60)}…"`
      : "no entry",
  );
  expect(
    entry?.humanDecided.toLowerCase().includes("overrode"),
    "override is recorded as a human override",
    entry?.humanDecided ?? "no entry",
  );
  expect(
    body.brief.decisionLog.length === 3,
    "decision log covers all three tensions",
    `${body.brief.decisionLog.length} entries`,
  );

  info("wedge", body.brief.wedge);
  return body;
}

// ---------------------------------------------------------------------------
// Gate 5 — token budget and disclosure table
// ---------------------------------------------------------------------------

function markdownTable(rows: StageTelemetry[], total: RunTelemetry) {
  const lines = [
    "| Stage | Provider | Model | Calls | Input tokens | Output tokens | Total tokens |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const stage of rows) {
    lines.push(
      `| ${stage.stage} | ${stage.provider} | ${stage.model} | ${stage.calls} | ${stage.inputTokens} | ${stage.outputTokens} | ${stage.inputTokens + stage.outputTokens} |`,
    );
  }

  const totalTokens = total.inputTokens + total.outputTokens;
  lines.push(
    `| **Total** | ${total.degraded ? "deterministic fallback" : "free tier"} | — | ${total.callsCount} | ${total.inputTokens} | ${total.outputTokens} | **${totalTokens}** |`,
  );
  lines.push("");
  lines.push(
    `Runtime cost: **$${total.estimatedCostUsd.toFixed(2)}** · token ceiling: ${TOTAL_TOKEN_TARGET.toLocaleString("en-US")} · cache: ${total.cacheHit ? "hit (0 tokens)" : "miss"}`,
  );

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log(`RedTeam GTM — pre-demo verification against ${BASE_URL}`);

  section("1. Secret leak scan");
  scanForSecrets();

  section("2. Provider health (no quota spent)");
  const health = await checkHealth();

  section("3. End-to-end audit on a built-in sample");
  const sample = SAMPLE_DATASETS[0];
  info("dataset", `${sample.title} (${sample.interviewCount} interviews)`);
  const audit = await runAudit(sample.thesis, sample.notes, "sample");

  section("4. Human judgment gate");
  await checkGateRejectsUnfinished(audit);
  const brief = await checkOverrideIsPreserved(audit);

  section("5. Token budget and AI disclosure");
  const stages: StageTelemetry[] = [
    ...audit.telemetry.stages,
    ...brief.telemetry.stages,
  ];
  const total: RunTelemetry = {
    stages,
    callsCount: audit.telemetry.callsCount + brief.telemetry.callsCount,
    inputTokens: audit.telemetry.inputTokens + brief.telemetry.inputTokens,
    outputTokens: audit.telemetry.outputTokens + brief.telemetry.outputTokens,
    cacheHit: audit.telemetry.cacheHit && brief.telemetry.cacheHit,
    estimatedCostUsd: 0,
    degraded: audit.telemetry.degraded || brief.telemetry.degraded,
  };
  const totalTokens = total.inputTokens + total.outputTokens;

  expect(
    totalTokens < TOTAL_TOKEN_TARGET,
    "total run is under the 6,500-token ceiling",
    `${totalTokens} tokens`,
  );

  console.log(`\n${markdownTable(stages, total)}\n`);

  if (health.mode === "deterministic-only") {
    console.log(
      "Note: no free-tier key was configured, so this run exercised the deterministic engine.\nRe-run with keys in .env.local before quoting these numbers as live-model telemetry.",
    );
  }

  console.log(
    `\nAll ${checksRun} checks passed. Paste the table above into the AI Disclosure Statement.\n`,
  );
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "unknown verification failure";
  console.error(`\nVerification failed: ${message}\n`);
  process.exit(1);
});
