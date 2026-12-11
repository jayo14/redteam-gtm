# RedTeam GTM

**Adversarial customer discovery & objection auditor for early-stage founders.**

Entry for the **AI Agents for Founders Challenge (HETIC 2026)**.

Founders don't fail at customer discovery because they can't collect notes. They
fail because they read polite encouragement as demand. RedTeam GTM ingests raw
discovery notes, tags every claim to a numbered source quote, actively hunts for
the evidence that contradicts the founder's thesis — and then refuses to write
the go-to-market brief until the founder resolves three strategic tensions in
their own words.

---

## The 90-second version

1. **Input** — paste a thesis and raw notes, or click one of two synthetic
   datasets.
2. **Audit** — notes are split into immutable quotes (`Q-01`…), classified into
   real pain / willingness to pay / existing workaround / polite flattery, and
   tested for contradictions.
3. **Judgment** — three strategic tensions. Pick a stance, write at least 20
   characters of reasoning, or mark the agent as having misread the context. The
   brief stays locked until all three are resolved.
4. **Brief** — a grounded GTM brief where every objection cites a real quote,
   plus a decision log recording what the agent flagged against what the human
   decided.

---

## Quick start

```bash
pnpm install
cp .env.example .env.local   # optional — see "Running with zero keys"
pnpm dev
```

Open http://localhost:3000.

### Running with zero keys

Every provider key is optional. With no keys at all the app runs on the
**deterministic fallback engine**: rule-based classification, template-composed
tensions, zero tokens, zero network calls. The UI labels that mode explicitly in
the telemetry bar. This is the deliberately supported path, not an error state.

`GET /api/health` reports which providers are configured and which model IDs
will be attempted first, without spending any quota.

### Pre-demo verification

```bash
pnpm dev                        # or: pnpm build && pnpm start
pnpm verify:demo                # add BASE_URL=https://… to hit a deployment
```

One command runs every compliance gate: a secret scan over `git ls-files`, a
zero-token health probe, a full audit on a bundled dataset (grounding, exactly
three tensions, `$0.00`), the hard gate rejecting a 19-character rationale with
`422`, an override whose rationale survives verbatim into the decision log, and a
final assertion that the whole run stays under 6,500 tokens. It prints the
telemetry table used in the AI Disclosure Statement, and exits non-zero on the
first failure so it can gate a deploy.

---

## Architecture

```
Browser                          Server (Vercel, Node runtime)
────────────────────────────     ───────────────────────────────────────────
PII scan (regex, local)  ─────►  POST /api/audit
                                  Stage 0  deterministic quote index (0 tokens)
                                    │
                                  Stage 1  extract signals        [fast model]
                                    │        zod + citation verify + 1 repair
                                  Stage 2  devil's advocate       [reasoning]
                                    │        exactly 3 tensions
Human checkpoint (client state) ─►  POST /api/brief   ← HARD GATE (422 if unmet)
                                    │
                                  Stage 4  grounded brief         [reasoning]
                                           decision log rebuilt from human words
```

### Directory map

| Path | Responsibility |
| :--- | :--- |
| `app/api/audit/route.ts` | Stages 1 + 2 in one invocation |
| `app/api/brief/route.ts` | Stage 4, gate enforced server-side |
| `app/api/health/route.ts` | Provider configuration diagnostic |
| `lib/agent/stage0-index.ts` | Deterministic quote splitter and indexer |
| `lib/agent/stage1-extract.ts` | Signal extraction stage |
| `lib/agent/stage2-audit.ts` | Contradiction auditor stage |
| `lib/agent/stage4-brief.ts` | Decision-bound brief stage |
| `lib/agent/fallback-engine.ts` | Zero-token engine for all three stages |
| `lib/agent/citations.ts` | Post-LLM citation verifier |
| `lib/agent/run-stage.ts` | Validate → repair → retry → fall back |
| `lib/providers/router.ts` | Groq → Google AI Studio → OpenRouter chain |
| `lib/llm/json-repair.ts` | Fence/prose/truncation-tolerant JSON parsing |
| `lib/llm/tokens.ts` | Hard per-stage token budgets |
| `lib/schemas/` | zod contracts shared by client, API and providers |
| `lib/cache.ts` | SHA-256 content-hash caching (client-authoritative) |

---

## Frugality

| Stage | Model role | Input cap | Output cap |
| :--- | :--- | ---: | ---: |
| Stage 1 — extract | fast | 2,400 | 850 |
| Stage 2 — audit | reasoning | 780 | 900 |
| Stage 4 — brief | reasoning | 820 | 740 |
| **Total ceiling** | | | **6,490 tokens** |

The caps sum to under 6,500 tokens by construction, so a full run — including one
repair round-trip — stays inside an 8,000 TPM free-tier ceiling. Inputs longer
than ~1,500 words are trimmed by Stage 0 and the audit reports exactly how many
quotes were dropped.

**Caching.** The cache key is `SHA-256(prompt version + thesis + normalized notes)`.
The authoritative cache is the browser's: a repeated run on the same inputs
replays the validated response in milliseconds with `cacheHit: true` and 0 tokens.
A module-scope LRU on the server is a best-effort optimisation only, because a
Vercel lambda may be cold between two judge clicks. Degraded (fallback) runs are
never cached, so a real outage is never replayed as if it were a normal result.

**Runtime cost is structurally zero.** `estimatedCostUsd` is typed as the literal
`0` in the telemetry schema, so no code path can ever report a paid run.

---

## Responsible AI

- **Synthetic data only in the product.** Both bundled datasets are invented.
  No real person, company or institution appears in them.
- **PII is scanned before transmission.** Email addresses, phone numbers, API keys
  and social profile links are detected in the browser before any network call,
  reported masked, and can be replaced with stable placeholders in one click.
- **Free tiers may log prompts.** The UI says so before you send anything. Do not
  paste un-anonymized customer data.
- **Grounding is enforced, not promised.** Every `[Q-XX]` citation is verified
  against the Stage 0 index. Fabricated IDs are removed from the output and
  reported in the export — never silently trusted.
- **No invented strategy.** If the model returns the wrong number of tensions or
  an objection with no valid citation, the run is retried once and then falls
  back. Nothing is padded to satisfy a schema.
- **The model may not paraphrase the human.** The decision log is rebuilt
  server-side from the founder's verbatim input, discarding whatever the model
  wrote into that field.
- **Known limitations.** If a founder only pasted positive interviews, the
  auditor cannot invent the customers they never spoke to — it emits an explicit
  selection-bias warning instead. Notes beyond ~1,500 words are truncated with a
  visible notice. The deterministic engine is a heuristic; it is honest about
  being one.
- **AI-assisted development** is disclosed in the Devpost submission. Every
  provider, free tier and model used at runtime is listed above.

---

## Testing

```bash
pnpm test        # 105 unit tests: indexer, gate, JSON repair, citations, providers, fallback
pnpm typecheck   # strict TypeScript
pnpm build       # production build
```

The gate is tested against its exact failure modes: a 19-character rationale is
rejected, whitespace padding does not count toward the minimum, an override
without an explanation is rejected, and a decision for an unknown tension is
rejected.

Provider tests pin the wire format: no retired Gemini 2.5 IDs, no
`thinkingBudget`/`thinkingConfig` in the request body, `responseMimeType`
`application/json`, and `RESOURCE_EXHAUSTED` classified as a provider-level stop
rather than a retry.

---

## Scope discipline

Deliberately **not** built: authentication, user accounts, databases, web
scrapers, audio transcription, billing, or team workspaces. Nothing here requires
an account, a credit card, or a paid API. One page, one workflow, three LLM calls.
