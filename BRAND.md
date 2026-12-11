# RedTeam GTM — brand system

## Idea
A second opinion that argues back. The product is a quote (the evidence) with a
red target on it (the red team). Tone: direct, calm, a little dry. Never hype,
never "AI-powered", never "supercharge".

## Voice
- Say what happened and what to do next: "Read the verdict, then make three calls."
- Name the human's role: "Your call", "in your own words".
- Admit limits plainly: "Offline engine. Keyword rules, not a language model."
- Forbidden words: seamless, unlock, leverage, game-changing, revolutionary.

## Logo
`components/brand/logo.tsx` and `app/icon.svg`: closing quotation mark beside a
red target ring on an ink tile. Minimum size 16px. Clear space = height of the
target ring. Do not recolour the ring; it is the only red in the mark.

## Colour (tokens in `app/globals.css`)
| Role | Token | Value | Use |
| :--- | :--- | :--- | :--- |
| Paper | `--color-paper` | #fbfaf7 | page |
| Ink | `--color-ink` | #14120f | text, primary button |
| Signal red | `--color-accent` | #9f2d20 | contradiction, risk HIGH, emphasis |
| Evidence green | `--color-signal-wtp` / `--color-ok` | #1f5c4a | willingness to pay, support |
| Caution amber | `--color-warn` | #8a5a12 | workaround, MEDIUM, offline notice |
| Flattery grey-violet | `--color-signal-flattery` | #6b6478 | polite flattery |
Meaning is never colour-only: every colour is paired with a text label.

## Type
Display: system serif (Georgia fallback) for verdicts and headings.
Body: system sans. Labels and citations: system mono, uppercase, +0.14em.
No web fonts: faster, works offline, passes the strict CSP.

## Components
- **Citation pill** `Q-07`: the unit of trust. Always clickable, always opens the raw quote.
- **Verdict card**: one risk word, one sentence, one proportion bar.
- **Tension card**: numbered 1-3, "for you" vs "against you" quotes.
- **Offline notice**: amber, honest, never hidden.

## Motion
None required. State changes are instant; the only animation is the busy spinner.

## Accessibility
Contrast >= 4.5:1 for body text, visible focus ring in signal red, radio groups
for ratings, `aria-live` step guide, keyboard reachable citation drawer.
