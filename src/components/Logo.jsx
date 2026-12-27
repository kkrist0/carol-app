/** La "C" è un anello di grafico con lo spicchio rosa staccato. */
export function Logo({ size = 24, className = "text-ink" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path d="M18.51 6.54A8.5 8.5 0 0 0 3.83 14.34" stroke="currentColor" strokeWidth="4" />
      <path d="M4.36 15.73A8.5 8.5 0 0 0 14.06 20.25" stroke="var(--muted)" strokeWidth="4" />
      <path d="M15.46 19.77A8.5 8.5 0 0 0 19.6 15.9" stroke="var(--accent)" strokeWidth="4.6" transform="translate(1.3 1.5)" />
    </svg>
  );
}
