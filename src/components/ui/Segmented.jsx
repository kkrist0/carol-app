/** Scelta tra poche viste o periodi. options: [{ value, label, title }]; `title` spiega una sigla. */
export const Segmented = ({ options, value, onChange, label, block, className = "" }) => (
  <div role="group" aria-label={label} className={`flex flex-wrap gap-1 max-[359px]:gap-0 rounded-full bg-card p-1 ring-1 ring-inset ring-line ${block ? "w-full" : "w-fit max-w-full"} ${className}`}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={value === option.value}
        title={option.title}
        aria-label={option.title && `${option.label}, ${option.title}`}
        onClick={() => onChange(option.value)}
        className={`relative min-h-8 min-w-11 whitespace-nowrap rounded-full px-2 max-[359px]:px-1 max-[359px]:text-xs min-[400px]:px-4 text-sm transition-colors after:absolute after:inset-x-0 after:-inset-y-1.5 ${block ? "flex-1" : ""} ${value === option.value ? "bg-accent-soft font-semibold text-accent-ink" : "text-muted hover:text-ink"}`}
      >
        {option.label}
      </button>
    ))}
  </div>
);
