# Product Requirements Document (PRD): RedTeam GTM

- **Product Name:** RedTeam GTM
- **Tagline:** Adversarial Customer Discovery & Objection Auditor for Early-Stage Founders
- **Competition:** AI Agents for Founders Challenge — HETIC 2026
- **Team:** John Ayobami Samuel (Technical & Agent Architect) & Bukola (Product, UX, Validation & Pitch Lead)
- **Target Submission Deadline:** December 18, 2026, 5:00 PM CET (WAT)
- **Document Version:** 1.0 (December 1, 2026)

---

## 1. Executive Summary

Early-stage founders regularly spend 1.5 to 3 hours manually reviewing raw customer discovery notes, interview transcripts, and community feedback—only to fall prey to confirmation bias by cherry-picking polite compliments and overlooking fatal switching barriers.

**RedTeam GTM** is a frugal, zero-cost multi-step AI agent that ingests raw customer discovery notes, tags every claim with verifiable quote IDs, actively hunts for **disconfirming evidence and hidden contradictions**, and enforces a **blocking Human Judgment Checkpoint**. Founders cannot generate a Go-To-Market (GTM) positioning brief until they confront specific strategic tensions, resolve trade-offs, and record their own rationale.

---

## 2. Problem Statement & Target User

### Core Founder Pain
- **Time Drain:** Structuring 8–15 messy interview transcripts into actionable pain points, willingness-to-pay (WTP) signals, and competitor workarounds is slow and repetitive.
- **Confirmation Bias:** Standard AI summarizers are sycophantic—they validate the founder's pitch instead of challenging weak assumptions, leading founders to build products users praise politely but refuse to pay for.

### Primary Persona
- **Early-Stage Technical or Student Founder** who has completed 5–15 discovery interviews, survey dumps, or public forum scans and needs to make a go/pivot/narrow-wedge decision before writing more code or launching a landing page.

---

## 3. HETIC 2026 Rubric Alignment

Every feature in this PRD exists to score directly against the official judging weights:

| Rubric Criterion | Weight | How RedTeam GTM Wins |
| :--- | :---: | :--- |
| **Business Value & Time Saved** | 25% | Automates repetitive discovery synthesis with a real, timed before-and-after benchmark across the team and >=2 external testers. |
| **Human Judgment by Design** | 20% | Replaces passive "Approve" buttons with a blocking **Strategic Tension Matrix** where founders must resolve 3 evidence-backed trade-offs and enter written rationales before unlocking output. |
| **Agent Design & Reliability** | 20% | Deterministic quote-ID pre-processing, strict JSON schema validation, multi-provider free-tier fallback chain, and graceful HTTP 429 handling. |
| **Frugality & Accessibility** | 15% | 100% free-tier/open-weight runtime, content-hash caching, compact prompts, live Token & Call Telemetry HUD, and zero-login live judge URL. |
| **User Experience** | 10% | One-click preloaded datasets for instant judge evaluation, clear 4-step progress rail, and clickable `[Q-XX]` source citation pills. |
| **Documentation & Responsible AI** | 10% | Explicit synthetic/anonymized data guardrails, live AI Disclosure Statement, free-tier data retention notice, and documented failure modes. |

---

## 4. Core Agent Workflow & Architecture

```mermaid
flowchart LR
    A[Raw Notes + Founder Thesis] --> B[Stage 0: Deterministic Pre-Processor<br/>Chunking, PII Check & Quote ID Tagger]
    B --> C{Cache Hit?}
    C -- Yes --> F
    C -- No --> D[Stage 1: Evidence & Signal Extractor<br/>Fast Free Model - JSON Schema]
    D --> E[Stage 2: Devil's Advocate Auditor<br/>Reasoning Free Model - Contradictions]
    E --> F[Stage 3: MANDATORY HUMAN CHECKPOINT<br/>Resolve 3 Tensions + Written Rationale]
    F --> G[Stage 4: Grounded GTM Brief Generator<br/>Citations + Founder Decisions]
    G --> H[Auditable Export: Markdown / JSON]
```

### Stage-by-Stage Functional Requirements

#### Stage 0: Input & Deterministic Pre-Processor (Zero LLM Calls)
- **FR-01 (Founder Hypothesis Input):** Founder enters a concise **Startup Thesis** (target user, core problem, proposed solution, and target price/model).
- **FR-02 (Discovery Source Input):** Founder either pastes raw interview/feedback notes (text or `.txt`/`.md` upload) OR selects one of **2 preloaded GDPR-safe synthetic datasets** (e.g., *Campus Attendance SaaS* and *Freelance Invoice Tracker*) for one-click judge testing.
- **FR-03 (Deterministic Quote Indexing):** Client/server code splits notes into atomic snippets and assigns immutable IDs (`Q-01`, `Q-02`, ..., `Q-N`) before any LLM call.
- **FR-04 (Client-Side PII Warning):** Regex pre-scan detects emails, phone numbers, or obvious personal identifiers and warns the user to anonymize before sending data to free-tier APIs.

#### Stage 1: Evidence & Signal Extractor Agent
- **FR-05 (Signal Classification):** Classifies indexed quotes into four explicit buckets:
  1. `REAL_PAIN` (concrete cost, lost time, or active frustration)
  2. `WTP_SIGNAL` (explicit budget, paid alternatives, or buying intent)
  3. `EXISTING_WORKAROUND` (spreadsheets, WhatsApp, manual habits that reduce switching urgency)
  4. `POLITE_FLATTERY` (vague praise like *"That sounds cool!"* with zero commitment)
- **FR-06 (Strict Grounding):** Every extracted insight MUST cite at least one valid `[Q-XX]` ID. Any citation ID not present in Stage 0 is automatically stripped/flagged by the validator.

#### Stage 2: Devil's Advocate & Contradiction Auditor
- **FR-07 (Disconfirming Evidence Hunt):** Explicitly tests the founder's thesis against the classified quotes to surface:
  - **Confirmation Bias Alerts:** Where the founder assumes demand backed only by `POLITE_FLATTERY`.
  - **Switching Friction:** Where `EXISTING_WORKAROUND` beats the proposed product on speed or cost.
  - **Segment Contradictions:** Where two sub-groups want conflicting workflows.
- **FR-08 (Strategic Tension Generation):** Generates exactly **3 high-stakes Strategic Tensions** (binary or 3-way strategic choices) backed by opposing `[Q-XX]` citations, plus an initial **Thesis Risk Score** (Low / Medium / High) with transparent reasoning.

#### Stage 3: Mandatory Human Judgment Checkpoint (Anti-Rubber-Stamp Gate)
- **FR-09 (Hard Execution Gate):** Stage 4 (GTM Brief generation) is **programmatically locked** (both in UI and API validation) until the founder completes the checkpoint.
- **FR-10 (Forced Trade-Off Resolution):** For each of the 3 Strategic Tensions, the founder must:
  1. **Choose a Strategic Stance** (e.g., *Narrow to Segment A*, *Pivot Pricing Anchor*, *Keep Original Thesis & Override Agent*, or *Flag for More Interviews*).
  2. **Inspect Cited Quotes:** Clicking any `[Q-XX]` badge highlights the exact raw quote in a side drawer/popover so the founder verifies context rather than trusting the summary blindly.
  3. **Enter a Written Rationale:** Minimum 20 characters explaining *why* they are making that call (prevents one-click rubber-stamping).
- **FR-11 (Disagreement & Challenge Control):** Founders can explicitly mark an AI-flagged objection as **"Agent Misread Context"** and supply corrected context, which is fed verbatim into Stage 4.

#### Stage 4: Grounded GTM Brief & Audit Export
- **FR-12 (Decision-Bound Output):** Generates a concise, actionable **GTM Positioning & Validation Brief** containing:
  - Revised Target Wedge & Positioning Statement (explicitly anchored to the founder's checkpoint choices)
  - Top 3 Verified Objections & Counter-Messaging (each citing `[Q-XX]`)
  - "Do Not Build Yet" Anti-Roadmap (features requested only via polite flattery)
  - Next 5 Discovery Questions to resolve remaining blind spots
  - **Founder Decision Log:** Side-by-side record of what the agent flagged vs. what the human decided and why.
- **FR-13 (Export):** One-click export to **Markdown (`.md`)** and **JSON (`.json`)** including the full citation map and token telemetry.

---

## 5. Free-Tier AI Stack & Frugality Architecture (Equal Access Policy)

> **Policy Rule:** Zero paid credits, zero paid API keys, zero credit cards at runtime. All limits verified as of December 1, 2026 (confirm live dashboard numbers again before final Devpost AI Disclosure submission).

### Multi-Provider Free Routing Chain

| Priority | Role | Provider & Plan | Model ID | Verified Free Limits (Dec 2026) |
| :---: | :--- | :--- | :--- | :--- |
| **1 (Primary)** | Stage 1 Extraction (Fast) | **Groq Cloud** (Free Tier) | `openai/gpt-oss-20b` | 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD |
| **1 (Primary)** | Stage 2 Audit & Stage 4 Brief | **Groq Cloud** (Free Tier) | `openai/gpt-oss-120b` | 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD |
| **2 (Fallback)** | Any Stage on 429 / Timeout | **Google AI Studio** (Free Tier) | `gemini-3.8-flash` or `gemma-4-31b-it` | Free per-project RPM/TPM/RPD (no billing account) |
| **3 (Fallback)** | Tertiary Free Router | **OpenRouter** (Free Tier) | `openrouter/free` | $0 free open-weight router (check live RPD cap) |
| **4 (Emergency)** | Offline / Quota Exhausted | **Local Deterministic Engine** | Heuristic keyword & rule parser | Unlimited, 0 tokens, explicitly labeled as Fallback Mode |

### Frugality Mechanisms (Targeting 15/15 Frugality Score)
1. **Strict Token Budget:** Target **< 6,500 total tokens across 3 LLM calls per complete run** (well under Groq's 8,000 TPM ceiling per model).
2. **Deterministic Pre-Processing:** Quote splitting, ID assignment, deduplication, and PII checks happen in TypeScript—never via LLM calls.
3. **Content-Hash Caching:** SHA-256 hash of `(thesis + normalizedNotes + stage)` caches Stage 1 & Stage 2 results so repeat runs on sample datasets or reloads consume **0 tokens**.
4. **Live Telemetry HUD:** A compact footer/panel displays real-time `Provider`, `Model`, `API Calls`, `Prompt + Completion Tokens`, `Cache Hits`, and `Runtime Cost ($0.00)` for full judge transparency.
5. **Bring-Your-Own-Free-Key (Optional):** Deployed judge URL uses server-side environment variables (never exposed to browser) so judges test with zero setup; local/self-hosted users can drop their own free Groq/Gemini key into `.env.local`.

---

## 6. Technical Stack & Data Contracts

### Tech Stack
- **Framework:** Next.js (App Router, TypeScript) managed with `pnpm`
- **Styling & UI:** Tailwind CSS + `shadcn/ui` (clean, high-contrast editorial layout; zero visual clutter)
- **Validation:** `zod` for strict LLM JSON schema parsing & API boundary validation
- **Hosting:** Vercel (Free Hobby Tier) — public, unauthenticated URL for judges
- **Repository:** Public GitHub repository with `.env.example`, architecture diagram, and 3-command local setup (`pnpm install`, set free key, `pnpm dev`)

### Core TypeScript Data Schemas

```ts
export interface IndexedQuote {
  id: string; // e.g., "Q-01"
  speaker?: string;
  text: string;
}

export interface SignalItem {
  quoteId: string; // Must exist in IndexedQuote[]
  category: "REAL_PAIN" | "WTP_SIGNAL" | "EXISTING_WORKAROUND" | "POLITE_FLATTERY";
  summary: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

export interface StrategicTension {
  id: string; // "T-01" | "T-02" | "T-03"
  title: string;
  founderAssumption: string;
  disconfirmingEvidence: string;
  supportingQuoteIds: string[];
  contradictingQuoteIds: string[];
  options: Array<{
    id: string;
    label: string;
    tradeoff: string;
  }>;
}

export interface HumanCheckpointDecision {
  tensionId: string;
  selectedOptionId: string; // or "OVERRIDE_AGENT"
  founderRationale: string; // Min 20 chars enforced server-side
  disagreedWithAgent: boolean;
  correctionNote?: string;
}

export interface RunTelemetry {
  provider: "groq" | "google-ai-studio" | "openrouter" | "deterministic-fallback";
  model: string;
  callsCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  estimatedCostUsd: 0;
}
```

---

## 7. Build-to-Wow Scope Boundary

### In Scope (MVP — Must Be Bulletproof)
- Single-page guided 4-step workflow (Input $\rightarrow$ Audit & Tensions $\rightarrow$ Human Checkpoint $\rightarrow$ Grounded GTM Brief).
- 2 realistic, synthetic, preloaded founder discovery datasets for instant 1-click testing.
- Custom paste + `.txt`/`.md` upload support.
- Clickable `[Q-XX]` source citation inspector.
- Blocking 3-tension Human Judgment Checkpoint with rationale validation and agent-override option.
- Multi-provider free fallback chain + caching + live Token/Cost Telemetry HUD.
- Markdown & JSON export of final brief + decision audit log.

### Explicitly Out of Scope (Do Not Build)
- User authentication, accounts, or persistent multi-tenant databases.
- Automated web scraping, Reddit/X OAuth integrations, or audio transcription pipelines.
- Billing, Stripe, or paid API integrations.
- Multi-project workspaces or team collaboration chat.

---

## 8. Validation & Time-Saved Measurement Protocol

Directly aligned with HETIC's official build path:

1. **Step 1 — Timed Manual Baseline (Before Building UI):**
   - Take Sample Dataset #1 (12 synthetic founder discovery interviews, ~1,800 words).
   - Manually tag pain points, workarounds, polite flattery, top 3 contradictions, and draft a 1-page GTM positioning brief using a doc/spreadsheet.
   - Record exact stopwatch minutes per sub-task (`Baseline_Minutes`).
2. **Step 2 — External User Testing (>= 2 External Testers):**
   - Recruit at least 2 university/student founders outside the team.
   - Give them the live URL with **zero verbal coaching** (tests the 10% UX criterion).
   - Measure:
     - Completion time from paste to exported GTM brief (`Agent_Plus_Human_Minutes`)
     - Time spent specifically inside the Human Judgment Checkpoint (proving thoughtful engagement, not blind clicking)
     - Whether they caught at least one assumption they would have missed manually
     - Any UX friction points (fix before Dec 16)
3. **Step 3 — Time-Saved Calculation:**
   - Report both raw time saved (`Baseline - Agent_Plus_Human`) and percentage reduction transparently in the Devpost **Time-Saved Report**, separating **AI compute time** from **Human Judgment time**.

---

## 9. Responsible AI, Privacy & Known Limitations

- **Data Privacy & GDPR Compliance:**
  - All built-in demo datasets are **100% synthetic** (zero real personal data).
  - UI explicitly warns users not to paste un-anonymized customer PII because free tiers (e.g., Google AI Studio free tier) may log prompts for product improvement.
- **Hallucination & Citation Guardrails:**
  - Post-processing validates every `[Q-XX]` citation against the original deterministic quote map and flags ungrounded claims.
- **Known Limitations & Failure Modes:**
  - **Garbage-In Bias:** If a founder only pastes cherry-picked positive interviews, the Devil's Advocate cannot invent missing customer segments—it explicitly warns *"Low disconfirming signal in input; sample may suffer from selection bias."*
  - **Context Length Ceiling:** Free-tier TPM limits cap single runs to ~2,500–3,000 words (~15–20 condensed interview notes); larger dumps require batching.
  - **Free-Tier Rate Limits:** Sudden traffic spikes during judging may trigger HTTP 429s; mitigated via multi-provider fallback + caching + deterministic fallback mode.
  - **AI-Assisted Development Disclosure:** All AI coding/design tools used while building RedTeam GTM will be transparently declared in the Devpost AI Disclosure Statement.

---

## 10. 17-Day Delivery Roadmap (Dec 1 – Dec 18, 2026)

| Window | Owner | Milestones & Deliverables |
| :--- | :--- | :--- |
| **Dec 1 – Dec 2** | Bukola + John | Finalize 2 synthetic discovery datasets; run **Timed Manual Baseline**; lock Devpost team roster. |
| **Dec 3 – Dec 8** *(50% Core Build)* | John (Backend/Agent) & Bukola (UX/Copy) | Build Next.js app, Stage 0 Quote Tagger, Stage 1 & 2 prompts + `zod` schemas, blocking Stage 3 Human Checkpoint UI, Stage 4 GTM Brief & Markdown/JSON export. |
| **Dec 9 – Dec 12** *(25% Integration)* | John | Wire Groq $\rightarrow$ Google AI Studio $\rightarrow$ OpenRouter $\rightarrow$ Deterministic fallback chain; add content-hash caching and live Token Telemetry HUD; deploy to Vercel. |
| **Dec 13 – Dec 14** *(Validation)* | Bukola + John | Run unguided tests with **>= 2 external users**; log timed metrics & UX fixes; generate Architecture Diagram. |
| **Dec 15 – Dec 17** *(25% Polish & Docs)* | Bukola (Video/Docs) & John (Repo/QA) | Record & edit **<= 3-min YouTube/Vimeo demo** showing full run + Human Checkpoint; complete Devpost sections (AI Disclosure, Time-Saved, Human Judgment, Responsible AI); run secret-scan on public GitHub repo. |
| **Dec 18 (by 2:00 PM CET)** | Both | Final end-to-end judge simulation test and Devpost submission (**3 hours before the 5:00 PM CET hard deadline**). |

---

## 11. Pre-Submission Compliance Checklist

- [ ] Team has 2–4 registered higher-education students (John + Bukola confirmed on Devpost)
- [ ] Runtime uses 100% free models / free tiers (zero paid credits)
- [ ] Blocking Human Judgment Checkpoint works live and is prominently shown in the demo video
- [ ] Demo video is <= 3 minutes on YouTube or Vimeo
- [ ] Deployed live URL works for judges at zero cost with zero login required
- [ ] Public GitHub repo includes setup instructions and passes secret/API-key scan
- [ ] Architecture diagram added to Devpost project page & repo README
- [ ] AI Disclosure Statement completed (every model, provider, free tier, live limits, calls/tokens per run, plus AI coding tools declared)
- [ ] Time-Saved Report completed (manual baseline vs. agent + external tester measurements)
- [ ] Human Judgment section completed (what agent does, what human decides, and why)
- [ ] Responsible AI section completed (data, privacy, limits, bias, failure cases)
- [ ] Project page in English submitted before **December 18, 2026, 5:00 PM Paris time (CET)**
