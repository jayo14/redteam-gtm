const BEATS = [
  {
    n: "1",
    title: "Paste your notes",
    body: "Raw interviews or a sample. Every line gets a number: Q-01, Q-02…",
  },
  {
    n: "2",
    title: "We attack your thesis",
    body: "The agent hunts for polite flattery, free workarounds and conflicting customers. It cites a quote for every claim.",
  },
  {
    n: "3",
    title: "You make three calls",
    body: "The brief stays locked until you decide each tension in your own words.",
  },
  {
    n: "4",
    title: "Get a brief you can defend",
    body: "A go-to-market brief bound to your decisions, with a log of agent versus you.",
  },
] as const;

export function HowItWorks() {
  return (
    <section aria-labelledby="hero-heading" className="border-b border-[color:var(--color-rule)] pb-8">
      <p className="label-eyebrow">For founders who have done the interviews</p>
      <h2
        id="hero-heading"
        className="mt-2 max-w-3xl font-[family-name:var(--font-display)] text-4xl leading-[1.08] tracking-tight md:text-5xl"
      >
        Your interviews said <em className="text-[color:var(--color-accent)]">&ldquo;great idea.&rdquo;</em>{" "}
        Did anyone say <em>&ldquo;I&rsquo;ll pay&rdquo;?</em>
      </h2>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[color:var(--color-ink-soft)]">
        Summarisers agree with you. RedTeam GTM argues with you: it finds the
        evidence against your thesis, shows its sources, and makes you decide
        before it writes a word of strategy.
      </p>
      <ol className="mt-6 grid gap-px bg-[color:var(--color-rule)] sm:grid-cols-2 lg:grid-cols-4">
        {BEATS.map((beat) => (
          <li key={beat.n} className="bg-[color:var(--color-paper)] p-4">
            <span className="font-[family-name:var(--font-display)] text-2xl text-[color:var(--color-accent)]">
              {beat.n}
            </span>
            <p className="mt-1 text-sm font-medium">{beat.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--color-ink-soft)]">{beat.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
