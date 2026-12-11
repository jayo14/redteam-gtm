import type { Stage4Result } from "@/lib/schemas/brief";
import type { HumanCheckpointDecision } from "@/lib/schemas/decisions";
import { OVERRIDE_AGENT } from "@/lib/schemas/decisions";
import type { IndexedQuote, QuoteIndex } from "@/lib/schemas/quotes";
import type { SignalItem, Stage1Result } from "@/lib/schemas/signals";
import type {
  BiasAlert,
  Stage2Result,
  StrategicTension,
  ThesisRisk,
} from "@/lib/schemas/tensions";

/**
 * Deterministic fallback engine — 0 tokens, 0 network, unlimited runs.
 *
 * This is not a placeholder. If every free tier is rate-limited during judging,
 * the product must still complete a real audit rather than show an error. It
 * implements the same contract as the LLM stages with transparent heuristics,
 * and the UI labels the run as fallback mode so nobody mistakes it for model
 * output.
 */

const CUES = {
  WTP_SIGNAL: [
    /\bpay(?:ing|s|d)?\b/i,
    /\bwe (?:already )?(?:bought|use|tried)\b[^.]{0,40}\b(?:tool|software|app|subscription)\b/i,
    /[$₦€£]\s?\d/,
    /\b\d+\s?(?:dollars|naira|euros?|pounds?|usd|gbp|eur)\b/i,
    /\bbudget\b/i,
    /\bsubscri(?:be|ption|bing)\b/i,
    /\bper (?:month|seat|class|user)\b/i,
    /\bworth (?:it|paying)\b/i,
    /\bcharge(?:s|d)? (?:us|me|them)\b/i,
  ],
  REAL_PAIN: [
    /\bcost(?:s|ing)?\b/i,
    /\bwaste(?:s|d)?\b/i,
    /\bmanual(?:ly)?\b/i,
    /\b(?:hours?|mins?|minutes?)\s(?:a|per|every)\s(?:week|day|month)\b/i,
    /\bbreaks?\b|\bbroke\b/i,
    /\bmess(?:y)?\b/i,
    /\btedious\b/i,
    /\bfrustrat/i,
    /\bstruggl/i,
    /\bforget(?:s|ting)?\b/i,
    /\blost\b|\blose\b|\blosing\b/i,
    /\bdup(?:licate|licates|licated)\b/i,
    /\berrors?\b/i,
    /\brework\b/i,
    /\bchas(?:e|ing)\b/i,
    /\bnightmare\b|\bheadache\b/i,
    /\bcan'?t\b|\bcannot\b/i,
  ],
  EXISTING_WORKAROUND: [
    /\bspreadsheet/i,
    /\bgoogle sheets?\b/i,
    /\bexcel\b/i,
    /\bwhats ?app\b/i,
    /\bnotebook/i,
    /\bpaper\b/i,
    /\bsticky notes?\b/i,
    /\btrello\b|\bairtable\b|\bnotion\b/i,
    /\bcopy[- ]?paste/i,
    /\bwe just\b/i,
    /\bdo it by hand\b/i,
  ],
  POLITE_FLATTERY: [
    /\bsounds? (?:cool|great|nice|interesting|awesome|useful)\b/i,
    /\blove (?:the|your) idea\b/i,
    /\b(?:that'?s|what) a (?:great|cool|nice) idea\b/i,
    /\bkeep me (?:posted|updated|in the loop)\b/i,
    /\blet me know when\b/i,
    /\bgood luck\b/i,
    /\bwould be (?:nice|handy|cool)\b/i,
    /\bdefinitely (?:useful|needed)\b/i,
    /\bI'?d (?:probably )?use it\b/i,
  ],
} as const;

const PRECEDENCE: SignalItem["category"][] = [
  "WTP_SIGNAL",
  "REAL_PAIN",
  "EXISTING_WORKAROUND",
  "POLITE_FLATTERY",
];

export interface Classification {
  category: SignalItem["category"];
  score: number;
  confidence: SignalItem["confidence"];
}

/** "nobody would pay", "I do not see who would pay": the opposite of intent. */
const NEGATED_PAYMENT =
  /\b(?:do(?:es)?\s?n[o']t|don'?t|doesn'?t|not|nobody|no one|never|won'?t|wouldn'?t|can'?t afford)\b[^.!?]{0,50}\b(?:pay|paying|budget|buy|afford|subscri\w*)/i;

/** Classifies a single quote by weighted cue matches. Pure and total. */
export function classifyQuote(text: string): Classification {
  const scores = new Map<SignalItem["category"], number>();

  for (const category of PRECEDENCE) {
    let hits = 0;
    for (const cue of CUES[category]) {
      if (cue.test(text)) hits += 1;
    }
    // Negated payment talk is evidence AGAINST demand, never for it.
    if (category === "WTP_SIGNAL" && NEGATED_PAYMENT.test(text)) hits = 0;
    // Money and hours are the strongest evidence a founder can get.
    if (category === "WTP_SIGNAL" && hits > 0 && /[$₦€£]|\bdollars?\b|\bnaira\b/i.test(text)) {
      hits += 1;
    }
    scores.set(category, hits);
  }

  let best: SignalItem["category"] = "POLITE_FLATTERY";
  let bestScore = 0;
  for (const category of PRECEDENCE) {
    const score = scores.get(category) ?? 0;
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }

  if (bestScore === 0) {
    return { category: "POLITE_FLATTERY", score: 0, confidence: "LOW" };
  }

  return {
    category: best,
    score: bestScore,
    confidence: bestScore >= 2 ? "HIGH" : "MEDIUM",
  };
}

function firstWords(text: string, count: number): string {
  const words = text.trim().split(/\s+/);
  const slice = words.slice(0, count).join(" ");
  return words.length > count ? `${slice}…` : slice;
}

export function deterministicStage1(index: QuoteIndex): Stage1Result {
  const signals: SignalItem[] = [];

  for (const quote of index.quotes) {
    const { category, score, confidence } = classifyQuote(quote.text);
    // Quotes carrying no signal at all (poser questions, logistics) are
    // omitted, mirroring the model's instructions.
    if (score === 0) continue;

    signals.push({
      quoteId: quote.id,
      category,
      summary: firstWords(quote.text, 14),
      confidence,
    });
  }

  if (signals.length === 0) {
    const first = index.quotes[0];
    signals.push({
      quoteId: first.id,
      category: "POLITE_FLATTERY",
      summary: firstWords(first.text, 14),
      confidence: "LOW",
    });
  }

  return { signals };
}

function idsFor(signals: SignalItem[], category: SignalItem["category"]): string[] {
  return signals
    .filter((signal) => signal.category === category)
    .sort((a, b) => (a.confidence === "HIGH" ? -1 : 1))
    .map((signal) => signal.quoteId);
}

function quoteText(index: QuoteIndex, id: string): string {
  return index.quotes.find((quote) => quote.id === id)?.text ?? "";
}

function padId(quotes: IndexedQuote[]): string {
  return quotes[0]?.id ?? "Q-01";
}

function tie(list: string[], fallback: string): string[] {
  return list.length > 0 ? [...new Set(list)].slice(0, 4) : [fallback];
}

function opposing(supporting: string[], candidates: string[], fallback: string): string[] {
  const filtered = candidates.filter((id) => !supporting.includes(id));
  if (filtered.length > 0) return [...new Set(filtered)].slice(0, 4);
  const alternative = supporting.find((id) => id !== supporting[0]);
  return alternative ? [alternative] : [fallback];
}

const SEGMENT_PAIRS: Array<[RegExp, RegExp]> = [
  [/\bstudents?\b/i, /\bteachers?\b|\blecturers?\b/i],
  [/\bfreelancers?\b/i, /\bagenc(?:y|ies)\b/i],
  [/\bsmall (?:teams?|business(?:es)?)\b/i, /\benterprise\b/i],
  [/\bmobile\b/i, /\bdesktop\b|\bweb\b/i],
];

export function deterministicStage2(
  thesis: string,
  index: QuoteIndex,
  stage1: Stage1Result,
): Stage2Result {
  const pain = idsFor(stage1.signals, "REAL_PAIN");
  const wtp = idsFor(stage1.signals, "WTP_SIGNAL");
  const workaround = idsFor(stage1.signals, "EXISTING_WORKAROUND");
  const flattery = idsFor(stage1.signals, "POLITE_FLATTERY");
  const fallbackId = padId(index.quotes);

  const biasAlerts: BiasAlert[] = [];

  if (flattery.length > 0 && wtp.length === 0) {
    biasAlerts.push({
      type: "CONFIRMATION_BIAS",
      claim: `${flattery.length} quote(s) express enthusiasm but none mention a budget, a paid alternative or buying intent. Enthusiasm is not demand.`,
      quoteIds: flattery.slice(0, 3),
    });
  }

  if (workaround.length >= 2) {
    biasAlerts.push({
      type: "SWITCHING_FRICTION",
      claim: `${workaround.length} quote(s) describe a free workaround in active use. A working habit is the real competitor, not another startup.`,
      quoteIds: workaround.slice(0, 3),
    });
  }

  for (const [a, b] of SEGMENT_PAIRS) {
    const left = index.quotes.find((quote) => a.test(quote.text));
    const right = index.quotes.find(
      (quote) => quote !== left && b.test(quote.text),
    );
    if (left && right) {
      biasAlerts.push({
        type: "SEGMENT_CONTRADICTION",
        claim: "Two groups in the notes describe different workflows. One product cannot be optimised for both.",
        quoteIds: [left.id, right.id],
      });
      break;
    }
  }

  // A keyword engine cannot tell who the buyer is, whether a past payment was
  // renewed, or whether "pay" was negated in context. An adversarial auditor
  // must not clear a thesis on that basis, so this engine never returns LOW.
  const riskScore: ThesisRisk =
    wtp.length === 0 || (flattery.length > 0 && flattery.length >= pain.length)
      ? "HIGH"
      : "MEDIUM";

  const selectionBiasWarning = pain.length === 0 || wtp.length === 0;

  const painSupport = tie(pain, fallbackId);
  const tensionOne: StrategicTension = {
    id: "T-01",
    title: "Which segment do we build for first?",
    founderAssumption: firstWords(thesis, 22) || "The described user is the right first customer.",
    disconfirmingEvidence:
      wtp.length === 0
        ? `${pain.length} quote(s) describe pain but none show buying intent. Nobody here has shown they would pay.`
        : wtp.length < pain.length
          ? `Only ${wtp.length} quote(s) show buying intent against ${pain.length} describing pain. Some of the people in pain have not shown they would pay.`
          : `${wtp.length} quote(s) show buying intent against ${pain.length} describing pain. Check that the payers are the same people as the buyer you plan to sell to.`,
    supportingQuoteIds: painSupport,
    contradictingQuoteIds: opposing(painSupport, flattery, fallbackId),
    options: [
      {
        id: "A",
        label: "Narrow to the loudest pain segment",
        tradeoff: "A smaller market, but the evidence is real.",
      },
      {
        id: "B",
        label: "Stay broad and serve everyone",
        tradeoff: "Larger reach, weaker positioning, thinner proof.",
      },
      {
        id: "C",
        label: "Stop and run more interviews",
        tradeoff: "Slower, but avoids building on a guess.",
      },
    ],
  };

  const workSupport = tie(workaround, fallbackId);
  const tensionTwo: StrategicTension = {
    id: "T-02",
    title: "What are we actually displacing?",
    founderAssumption: "Unstated in the thesis, but implied: customers have no adequate option today.",
    disconfirmingEvidence:
      workaround.length === 0
        ? "No quote describes a current workaround. That is either a genuine gap or a question you never asked."
        : `${workaround.length} quote(s) describe a free workaround already in use (sheets, manual habits, chat threads). Switching that costs effort even when it saves money.`,
    supportingQuoteIds: workSupport,
    contradictingQuoteIds: opposing(workSupport, wtp, fallbackId),
    options: [
      {
        id: "A",
        label: "Price below their current workaround",
        tradeoff: "Easy to adopt, weak revenue per account.",
      },
      {
        id: "B",
        label: "Charge against the hours saved",
        tradeoff: "Strong story, requires a hard number to prove.",
      },
      {
        id: "C",
        label: "Replace only the painful step",
        tradeoff: "Narrower scope, far faster to ship.",
      },
    ],
  };

  const flatterySupport = tie(flattery, painSupport[0]);
  const tensionThree: StrategicTension = {
    id: "T-03",
    title: "What do we refuse to build yet?",
    founderAssumption: "Unstated in the thesis, but implied: positive reactions mean people want these features.",
    disconfirmingEvidence:
      flattery.length === 0
        ? "No quote is pure encouragement. Still check every requested feature for a budget, a deadline or a commitment."
        : `${flattery.length} quote(s) are encouragement with no commitment attached. Building for praise is the most expensive mistake in early discovery.`,
    supportingQuoteIds: flatterySupport,
    contradictingQuoteIds: opposing(flatterySupport, pain, fallbackId),
    options: [
      {
        id: "A",
        label: "Defer every flattery-only feature",
        tradeoff: "Focused scope, maybe slower demo appeal.",
      },
      {
        id: "B",
        label: "Prototype one to re-ask about it",
        tradeoff: "One extra build, one sharper future interview.",
      },
      {
        id: "C",
        label: "Keep the original roadmap",
        tradeoff: "Momentum, at the risk of building for the wrong signal.",
      },
    ],
  };

  return {
    riskScore,
    riskReasoning: `Deterministic audit of ${index.quotes.length} quotes: ${pain.length} pain, ${wtp.length} payment, ${workaround.length} workaround, ${flattery.length} flattery. ${riskScore === "HIGH" ? "Payment evidence is too thin to treat the thesis as validated." : riskScore === "MEDIUM" ? "Payment words appear in the notes, but keyword rules cannot confirm who the buyer is or whether past spend was renewed. Verify each payment quote yourself." : ""}`,
    biasAlerts,
    selectionBiasWarning,
    tensions: [tensionOne, tensionTwo, tensionThree],
  };
}

function optionLabel(tension: StrategicTension, decision: HumanCheckpointDecision): string {
  if (decision.selectedOptionId === OVERRIDE_AGENT) {
    return "Overrode the agent";
  }
  return (
    tension.options.find((option) => option.id === decision.selectedOptionId)?.label ??
    "Unresolved"
  );
}

/** The founder's own words, never paraphrased by a model. */
export function buildDecisionLog(
  tensions: StrategicTension[],
  decisions: HumanCheckpointDecision[],
) {
  return tensions.map((tension) => {
    const decision = decisions.find((d) => d.tensionId === tension.id);
    return {
      tensionId: tension.id,
      agentFlagged: firstWords(tension.disconfirmingEvidence, 24),
      humanDecided: decision ? optionLabel(tension, decision) : "Unresolved",
      rationale: decision?.founderRationale ?? "",
    };
  });
}

export function deterministicStage4(
  thesis: string,
  index: QuoteIndex,
  stage1: Stage1Result,
  tensions: StrategicTension[],
  decisions: HumanCheckpointDecision[],
): Stage4Result {
  const pain = idsFor(stage1.signals, "REAL_PAIN");
  const wtp = idsFor(stage1.signals, "WTP_SIGNAL");
  const workaround = idsFor(stage1.signals, "EXISTING_WORKAROUND");
  const flattery = idsFor(stage1.signals, "POLITE_FLATTERY");
  const fallbackId = padId(index.quotes);

  const wedgeDecision = decisions.find((d) => d.tensionId === "T-01");
  const wedgeTension = tensions.find((t) => t.id === "T-01");
  const wedgeLabel =
    wedgeTension && wedgeDecision ? optionLabel(wedgeTension, wedgeDecision) : "narrower segment";

  const wedgeNote = wedgeDecision?.correctionNote?.trim();
  const wedgeWords = (wedgeNote || wedgeDecision?.founderRationale.trim() || "").replace(/\s+/g, " ");
  const founderVoice = wedgeWords ? ` Founder's reasoning: "${firstWords(wedgeWords, 22)}"` : "";

  const objectionSources: Array<{
    ids: string[];
    objection: string;
    counter: string;
  }> = [
    {
      ids: workaround,
      objection: "A free spreadsheet or manual habit already covers this.",
      counter:
        "Do not sell features. Sell the specific step that breaks when the sheet changes, and show the two minutes it gives back each session.",
    },
    {
      ids: wtp,
      objection: "We already pay for something, so a second tool is a hard sell.",
      counter:
        "Position as a replacement, not an addition, and price against what they already spend rather than against zero.",
    },
    {
      ids: flattery,
      objection: "People liked the demo, which feels like demand.",
      counter:
        "Ask each enthusiastic person for a specific commitment — a pilot date, a budget line, an intro — before counting them as a customer.",
    },
  ];

  const topObjections = objectionSources.slice(0, 3).map((source) => ({
    objection: source.objection,
    counterMessaging: source.counter,
    quoteIds: tie(source.ids, fallbackId).slice(0, 1),
  }));

  const flatteryQuote = quoteText(index, flattery[0] ?? fallbackId);
  const painQuote = quoteText(index, pain[0] ?? fallbackId);

  const nextQuestions: string[] = [
    "What did you do the last time this problem actually cost you money, step by step?",
    pain.length > 0
      ? `You mentioned "${firstWords(painQuote, 10)}" — how many hours a month does that add up to?`
      : "How many hours a month does this problem cost you today?",
    wtp.length > 0
      ? "What exactly are you paying for now, and who signs off on that spend?"
      : "Has anyone ever paid for a tool to solve this? What did it cost?",
    "Who else would have to agree before you could switch tools?",
    flattery.length > 0
      ? `You said "${firstWords(flatteryQuote, 10)}" — if this shipped next week, would you move your data over yourself?`
      : "If this shipped next week, what would stop you from using it on Monday?",
  ];

  return {
    wedge: `Founder's call: ${wedgeLabel.toLowerCase()}.${founderVoice}`.slice(0, 220),
    positioningStatement: `${firstWords(thesis, 26) || "A focused tool for the interviewed user."} Founder's decision on the first wedge: ${wedgeLabel.toLowerCase()}. The notes show ${pain.length > 0 ? "concrete, repeated cost" : "the clearest stated problem"} there, rather than encouragement. Lead with the single painful step (${firstWords(painQuote, 8) || "the manual work"}), not the full platform vision.`,
    topObjections,
    antiRoadmap: [
      {
        feature:
          flattery.length > 0
            ? `Anything requested only as praise: "${firstWords(flatteryQuote, 10)}"`
            : "Anything requested only as praise",
        why:
          "Supported only by POLITE_FLATTERY quotes, with no budget, no deadline and no commitment attached. Do not build yet.",
      },
    ],
    nextQuestions: nextQuestions.slice(0, 5),
    decisionLog: buildDecisionLog(tensions, decisions),
  };
}
