/**
 * Client-side PII pre-scan.
 *
 * Runs in the browser before any network call, so a founder can anonymize raw
 * interview notes before they reach a third-party free tier. It warns rather
 * than blocks: the founder owns the data and the decision.
 *
 * Matches are reported MASKED. We never echo the full identifier back into the
 * DOM or a log line — a PII warning that leaks the PII defeats itself.
 */

export const PII_TYPES = [
  "email",
  "phone",
  "api_key",
  "social_profile",
] as const;

export type PiiType = (typeof PII_TYPES)[number];

export interface PiiFinding {
  type: PiiType;
  /** 1-based line number in the pasted text. */
  line: number;
  /** Partially redacted, e.g. `a***@e***.com`. */
  masked: string;
}

export const PII_LABELS: Record<PiiType, string> = {
  email: "Email address",
  phone: "Phone number",
  api_key: "API key or token",
  social_profile: "Social profile link",
};

const PATTERNS: Array<{ type: PiiType; re: RegExp }> = [
  { type: "email", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  {
    type: "api_key",
    re: /\b(?:sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
  },
  {
    type: "social_profile",
    re: /https?:\/\/(?:www\.)?(?:linkedin\.com\/in|twitter\.com|x\.com)\/[^\s)>\]]+/gi,
  },
  {
    // Candidate phone numbers; digit count is validated below to avoid
    // matching dates, prices and IDs.
    type: "phone",
    re: /\+?\d[\d\s().-]{7,}\d/g,
  },
];

function mask(value: string): string {
  const trimmed = value.trim();
  if (trimmed.includes("@")) {
    const [user, domain] = trimmed.split("@");
    const domainTail = domain?.split(".").pop() ?? "";
    return `${user.slice(0, 1)}***@${domain.slice(0, 1)}***.${domainTail}`;
  }
  if (trimmed.length <= 4) return "*".repeat(trimmed.length);
  return `${trimmed.slice(0, 2)}${"*".repeat(Math.min(6, trimmed.length - 4))}${trimmed.slice(-2)}`;
}

function countDigits(value: string): number {
  return (value.match(/\d/g) ?? []).length;
}

function lineNumberAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

export function scanPii(text: string): PiiFinding[] {
  if (!text) return [];
  const findings: PiiFinding[] = [];
  const seen = new Set<string>();

  for (const { type, re } of PATTERNS) {
    re.lastIndex = 0;
    for (const match of text.matchAll(re)) {
      const value = match[0];
      const offset = match.index ?? 0;

      if (type === "phone") {
        const digits = countDigits(value);
        // Below 9 digits is a date, price or order number, not a phone.
        if (digits < 9 || digits > 15) continue;
        // Require a phone-ish separator so "123456789" in prose is not flagged
        // unless it also carries formatting.
        if (!/[\s().-]/.test(value)) continue;
      }

      const key = `${type}:${value}`;
      if (seen.has(key)) continue;
      seen.add(key);

      findings.push({
        type,
        line: lineNumberAt(text, offset),
        masked: mask(value),
      });
    }
  }

  return findings.sort((a, b) => a.line - b.line);
}

/**
 * Replaces detected identifiers with stable placeholders, in document order,
 * so the text stays readable and quotable after redaction.
 */
export function anonymizeText(text: string): {
  text: string;
  replacements: number;
} {
  let output = text;
  let replacements = 0;

  const counters: Record<PiiType, number> = {
    email: 0,
    phone: 0,
    api_key: 0,
    social_profile: 0,
  };

  for (const { type, re } of PATTERNS) {
    output = output.replace(new RegExp(re.source, re.flags), (match) => {
      if (type === "phone") {
        const digits = countDigits(match);
        if (digits < 9 || digits > 15 || !/[\s().-]/.test(match)) return match;
      }
      counters[type] += 1;
      replacements += 1;
      return `[${type.toUpperCase()}_${counters[type]}]`;
    });
  }

  return { text: output, replacements };
}
