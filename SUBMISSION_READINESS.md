# Submission readiness — HETIC 2026 (deadline 18 Dec 2026, 17:00 CET)

Audited 11 Dec 2026 against the rubric in `PRD.md` §3 and the checklist in §11.

## Verified in code (typecheck, 105 tests, production build, `verify:demo` 16/16)
- Hard gate enforced server-side (422 on 19-char rationale, unknown tension, missing override note).
- Citations re-verified against a server-derived quote index; fabricated IDs stripped and reported.
- Decision log rebuilt from founder's verbatim words.
- Zero-key path completes a full run at $0.00; no secrets in tracked files.

## Fixed in this pass
| Area | Problem | Fix |
| :--- | :--- | :--- |
| Logic | Fallback tension T-01 said "only 6 buying quotes vs 5 pain… not shown they would pay" when buying intent exceeded pain | Evidence text now branches on the real counts |
| Logic | Fallback invented "founder assumptions" (T-02/T-03) as if from the thesis | Labelled as implied, not attributed to the founder |
| Logic | Zero-count categories were still described as evidence | Honest "no quote describes…" wording |
| Logic | Fallback brief ignored the founder's override/correction (contradicting the "correction is fed into Stage 4" claim) and produced a generic wedge | Wedge now carries the founder's own correction/rationale |
| Reliability | No global deadline: 3 providers x 2 models x 2 attempts x 12 s could exceed the 60 s function limit, so a judge would see a platform timeout instead of the fallback | 10 s route deadline + repair round skipped once a stage is slow |
| Security | Public routes spend a shared free-tier quota with no throttle | Best-effort 20 req/min/client limiter, 429 + Retry-After |
| Security | No security headers | CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy; `X-Powered-By` removed |

## Must do before submitting (cannot be done from the repo)
1. **Set `GROQ_API_KEY` (and ideally `GOOGLE_AI_API_KEY`) in Vercel.** With no keys the judge URL runs the heuristic engine only. On the bundled "Campus attendance — strong pain, weak buyer" dataset it reports risk LOW, which undercuts the demo. Run `pnpm verify:demo` against the deployed URL with keys and paste *that* telemetry table into the AI Disclosure.
2. **Confirm model IDs live** (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `openai/gpt-oss-*`, OpenRouter `:free` IDs) via `/api/health` and one real run; free-tier limits quoted in the PRD must be re-checked on the dashboards.
3. **Time-Saved Report (25% of score):** the timed manual baseline and >=2 external-tester sessions are not in the repo. Run them and report real numbers; do not estimate.
4. **Demo video** (<= 3 min, YouTube/Vimeo) showing the blocking checkpoint and an override.
5. **Devpost sections:** AI Disclosure (include AI coding tools), Human Judgment, Responsible AI, architecture diagram.
6. Confirm team eligibility (2-4 higher-education students) and the public repo/URL work logged out.

## Claims not to make
- "Time saved X%" until measured with real testers.
- Any live-model telemetry from a zero-key run.
- "Hard gate is tamper-proof": the API is stateless, so a hand-crafted request can supply its own tensions. It guarantees a human-written rationale per tension for the audit the client presents, not that the audit came from this server.
- Prompt-injection immunity: notes are untrusted text fed to the model; the citation verifier limits fabricated evidence but does not stop a note from steering wording.
