/**
 * Brand mark: a closing quotation mark with a red target dot.
 * The quote is the unit of evidence; the dot is the red team aiming at it.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="RedTeam GTM" fill="none">
      <rect x="1" y="1" width="30" height="30" rx="4" fill="#14120f" />
      <path d="M9 12.5h5.5V18c0 3-1.6 4.9-4.6 5.4l-.6-1.6c1.5-.5 2.2-1.4 2.3-2.8H9v-8.5Z" fill="#fbfaf7" />
      <circle cx="21.5" cy="16" r="4.2" stroke="#e2543f" strokeWidth="1.6" />
      <circle cx="21.5" cy="16" r="1.4" fill="#e2543f" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className="font-[family-name:var(--font-display)] text-2xl leading-none tracking-tight">
        RedTeam <span className="text-[color:var(--color-accent)]">GTM</span>
      </span>
    </span>
  );
}
