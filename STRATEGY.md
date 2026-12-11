# Winning plan — AI Agents for Founders Challenge (HETIC 2026)

Written 11 Dec 2026. Scores below are my own estimates against the published
rubric, not predictions. Judging is human; nothing here guarantees a result.

## 1. What the competition rewards
Source: the Devpost page (rules, criteria, judges). Past editions: none found or
verified; treat this as an unknown, not a pattern.

| Criterion | Weight | What a judge will actually look for |
| :--- | ---: | :--- |
| Business value & time saved | 25% | A **measured** before/after, not a claim |
| Human judgment by design | 20% | Does the tool make the user think harder? |
| Agent design & reliability | 20% | Coherent workflow, error handling, reproducible |
| Frugality & accessibility | 15% | Free models only, anyone can reuse |
| User experience | 10% | A founder can use it with zero help |
| Documentation & responsible AI | 10% | Honest limits |

Extra prize: **Critical Thinking by Design** (EUR 150). This is the product's
home turf; every decision should be defensible against it.

Disqualification risks: paid AI at runtime, undeclared AI coding tools, committed
keys, missing demo video, no free way for judges to test.

## 2. Honest score today (estimate)
| Criterion | Now | Why | Reachable by 17 Dec |
| :--- | ---: | :--- | ---: |
| Business value (25) | 11 | Good problem, **zero measured data** | 20 |
| Human judgment (20) | 17 | Hard gate, rationale, override, confidence shift | 19 |
| Agent design (20) | 16 | Schemas, citations, fallback, deadline; untested with live keys | 18 |
| Frugality (15) | 13 | $0, caps, cache, HUD | 14 |
| UX (10) | 6 | Flow now guided; unvalidated with outsiders | 8 |
| Docs/RAI (10) | 7 | Good README; Devpost sections not written | 9 |
| **Total** | **~70** | | **~88** |

The 18 points of headroom are almost all **evidence and submission work, not features**.

## 3. Why this can win
1. It is the only kind of entry that *argues back*. Most entries in this
   challenge will be summarisers, lead lists and drafters that agree with the user.
2. The checkpoint is a product mechanism, not a button: written rationale
   (server-enforced), override with correction, and a before/after confidence
   rating that makes the change in the founder's thinking measurable.
3. Frugality is structural: 6,490-token ceiling, $0 type-level, offline mode.

## 4. Where it is weak (fix or own it)
- No measured time saving. Without it, the 25% criterion is a guess.
- Offline engine is keyword rules; it never rates LOW on purpose. Judges must
  see the live-model path. Keys in Vercel are mandatory.
- One narrow task (post-interview synthesis). Fine, the brief asks for *one*
  concrete step, but the story must show it saves hours *and* prevents a wrong turn.
- UX has not been tried by a stranger.
- Prompt-injection and non-English notes are untested.

## 5. Seven-day plan (deadline 18 Dec, 17:00 Paris; submit by the 17th)
Devpost's header shows 23:00 GMT+1 but the rules and key dates say 17:00 CET.
Plan for 17:00.

| Day | Do | Done when |
| :--- | :--- | :--- |
| Fri 11 | Merge this branch. Add `GROQ_API_KEY` + `GOOGLE_AI_API_KEY` in Vercel. Deploy. Run `pnpm verify:demo` against the URL. | Real telemetry table from live models |
| Sat 12 | **Manual baseline.** Bukola does Sample 1 by hand with a stopwatch: tag quotes, find 3 contradictions, write a 1-page brief. Log minutes per sub-task. Then John runs the tool on it. | Two numbers: baseline minutes, tool minutes |
| Sun 13 | Recruit >= 2 outside student founders. Send the URL, no instructions. Screen-record. | Sessions booked |
| Mon 14 | Run sessions. Capture: total time, time in checkpoint, confidence before/after, what confused them, did they find something they would have missed. Export JSON from each. | 2+ exports, notes |
| Tue 15 | Fix the top 3 friction points from testers. Set `MANUAL_BASELINE_MINUTES` in `lib/ledger.ts` to the measured value. Draw architecture diagram. | Redeployed |
| Wed 16 | Record demo video (script below). Write all Devpost sections from real numbers. Secret scan. | Video uploaded, unlisted ok |
| Thu 17 | Cold run as a stranger on a phone and laptop. Submit. | Submission page shows "Submitted" |
| Fri 18 | Buffer only. | |

## 6. Demo video — 3:00 maximum
| Time | Beat | On screen |
| :--- | :--- | :--- |
| 0:00 | Hook: "Your interviews said great idea. Did anyone say I'll pay?" | Hero |
| 0:15 | The real problem and the manual cost (your measured baseline) | Title card with measured minutes |
| 0:30 | Pick a sample, **rate confidence 4/5** | Input, confidence |
| 0:50 | Run audit. Read the verdict aloud. Click a Q-07 pill: raw quote opens | Verdict, drawer |
| 1:20 | Three calls. Write one real rationale. **Override the agent once** with a correction | Checkpoint |
| 1:55 | Show the lock: try to generate with a 19-character rationale | Locked button / 422 |
| 2:05 | Re-rate confidence (4 -> 2). Brief appears | Brief, confidence shift |
| 2:25 | Time ledger and token HUD: real numbers, $0.00 | Ledger, HUD |
| 2:40 | Offline mode: kill the key, still completes, labelled honestly | Offline banner |
| 2:52 | Close: "It does not decide. It makes you." | Logo |

## 7. Judge questions to prepare (hypotheses from public job titles, not known preferences)
Titles are from the Devpost page and are unverified beyond it.
- Agentic-AI / platform engineers (e.g. the AI engineering and SRE leads): *What happens when a provider fails? How do you stop hallucinated citations? Is the gate bypassable?*
  Answer with: fallback chain + 10 s deadline, citation verifier, and the honest limit that the API is stateless so the gate guarantees a rationale for the audit presented.
- Founders / growth / GTM judges: *Would I use this tomorrow? Is the brief better than ChatGPT?*
  Answer with: tester quotes (real), the "it disagrees with you" difference, the decision log.
- Consultants / due-diligence judges: *Where is the evidence for the time saved?*
  Answer with the measured table. If you have only an estimate, say "estimate".
- Researcher: *Does the confidence shift mean anything?*
  Say: n is tiny, it is a measured signal, not a proof.

## 8. Claims you must not make
- Any time-saved number that was not stopwatched.
- "Tested by N founders" unless N people did, unguided.
- Live-model telemetry from an offline run.
- That the gate is tamper-proof, or that prompt injection is solved.
- That the offline engine is as good as a model.

## 9. Devpost submission checklist (maps to the required items)
- [ ] English project page, 1-paragraph summary at top
- [ ] Video <= 3:00 on YouTube/Vimeo, shows full run **including checkpoint**
- [ ] Judge-testable URL, no login, keys set so the live path runs
- [ ] Public repo, README setup, no secrets (`pnpm verify:demo` scans)
- [ ] Architecture diagram (README Mermaid -> export PNG)
- [ ] AI Disclosure: Groq gpt-oss-20b/120b, Google Gemini free tier, OpenRouter free; plan = free tier; tokens per run from the real table; **plus AI coding tools used to build** (declare them)
- [ ] Time-Saved Report: baseline vs tool, split agent compute vs human judgment, n and method stated
- [ ] Human Judgment section: agent proposes, human decides, why (see BRAND voice)
- [ ] Responsible AI: synthetic data, PII scan, free tiers may log prompts, limits (README)
