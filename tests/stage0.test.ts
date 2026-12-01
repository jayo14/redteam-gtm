import { describe, expect, it } from "vitest";
import { indexDiscoveryNotes } from "@/lib/agent/stage0-index";
import { anonymizeText, scanPii } from "@/lib/pii";

const NOTES = `Interviewer: How do you track attendance today?
Amara: We use one Google Sheet. Two TAs update it by hand after every session.
Interviewer: Have you paid for anything?
Amara: We tried a paid tool last term, it was 12 dollars a month per class.
Interviewer: What would you want from a new tool?
Tunde: Honestly anything that saves time sounds cool. Let me know when it ships.`;

describe("indexDiscoveryNotes", () => {
  it("assigns sequential IDs in document order", () => {
    const { index } = indexDiscoveryNotes(NOTES);
    expect(index.quotes.map((q) => q.id)).toEqual(
      index.quotes.map((_, i) => `Q-${String(i + 1).padStart(2, "0")}`),
    );
    expect(index.quotes[0].id).toBe("Q-01");
  });

  it("captures speakers from transcript prefixes", () => {
    const { index } = indexDiscoveryNotes(NOTES);
    const speakers = index.quotes.map((q) => q.speaker);
    expect(speakers).toContain("Amara");
    expect(speakers).toContain("Tunde");
  });

  it("is deterministic across runs", () => {
    const a = indexDiscoveryNotes(NOTES).index;
    const b = indexDiscoveryNotes(NOTES).index;
    expect(a).toEqual(b);
  });

  it("drops near-duplicate quotes", () => {
    const repeated = `${NOTES}\nAmara: We use one Google Sheet. Two TAs update it by hand after every session.`;
    const once = indexDiscoveryNotes(NOTES).index.quotes.length;
    const twice = indexDiscoveryNotes(repeated).index.quotes.length;
    expect(twice).toBe(once);
    expect(indexDiscoveryNotes(repeated).index.droppedReason).toContain(
      "near-duplicate",
    );
  });

  it("splits long paragraphs into citable chunks", () => {
    const long = Array.from(
      { length: 12 },
      (_, i) =>
        `Participant ${i} said the current spreadsheet breaks whenever the class list changes, costing them an hour.`,
    ).join(" ");
    const { index } = indexDiscoveryNotes(long);
    expect(index.quotes.length).toBeGreaterThan(1);
    for (const quote of index.quotes) {
      expect(quote.wordCount).toBeLessThanOrEqual(80);
    }
  });

  it("enforces the quote cap and says so", () => {
    const many = Array.from(
      { length: 30 },
      (_, i) =>
        `Respondent ${i} reported a different concrete problem number ${i} with the manual process.`,
    ).join("\n");
    const { index, truncated } = indexDiscoveryNotes(many, { maxQuotes: 10 });
    expect(index.quotes).toHaveLength(10);
    expect(truncated).toBe(true);
    expect(index.droppedCount).toBeGreaterThan(0);
    expect(index.droppedReason).toMatch(/free-tier token limits/);
  });

  it("enforces the word budget", () => {
    const lots = Array.from(
      { length: 40 },
      (_, i) =>
        `Person ${i} explained at length that the manual reconciliation step wastes their time every single week.`,
    ).join("\n");
    const { index } = indexDiscoveryNotes(lots, { maxWords: 120 });
    expect(index.wordCount).toBeLessThanOrEqual(120);
  });

  it("survives empty input with a placeholder quote", () => {
    const { index } = indexDiscoveryNotes("   \n\n  ");
    expect(index.quotes).toHaveLength(1);
    expect(index.quotes[0].id).toBe("Q-01");
  });

  it("strips markdown decoration and bullets", () => {
    const { index } = indexDiscoveryNotes("# Notes\n---\n- Priya said invoices go out late every month.\n");
    expect(index.quotes[0].text).toContain("invoices go out late");
    expect(index.quotes[0].text).not.toContain("#");
  });
});

describe("PII pre-scan", () => {
  it("detects email, phone and key material", () => {
    const text = [
      "Reach me at amara.okafor@example.com if you need the sheet.",
      "My number is +234 803 555 0142 for follow up.",
      "the key sk-abcdef0123456789abcdef leaked",
    ].join("\n");

    const findings = scanPii(text);
    const types = findings.map((f) => f.type);
    expect(types).toContain("email");
    expect(types).toContain("phone");
    expect(types).toContain("api_key");
  });

  it("never echoes the raw identifier", () => {
    const findings = scanPii("mail me: amara.okafor@example.com");
    const email = findings.find((f) => f.type === "email");
    expect(email).toBeDefined();
    expect(email?.masked).not.toContain("amara.okafor");
    expect(email?.masked).toContain("***");
  });

  it("ignores dates and prices that are not phone numbers", () => {
    const findings = scanPii("We paid 120000 naira on 2026-12-01 for the sheet.");
    expect(findings.filter((f) => f.type === "phone")).toHaveLength(0);
  });

  it("anonymizes with stable placeholders", () => {
    const { text, replacements } = anonymizeText(
      "a@example.com and b@example.com",
    );
    expect(replacements).toBe(2);
    expect(text).toBe("[EMAIL_1] and [EMAIL_2]");
  });
});
