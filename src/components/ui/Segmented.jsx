/** Scelta tra poche viste o periodi. options: [{ value, label }] */
export const Segmented = ({ options, value, onChange, label, block, className = "" }) => (
  <div role="group" aria-label={label} className={`flex gap-1 rounded-full border border-line bg-card p-1 ${block ? "w-full" : "w-fit max-w-full overflow-x-auto"} ${className}`}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={value === option.value}
        onClick={() => onChange(option.value)}
        className={`min-h-9 whitespace-nowrap rounded-full px-2 min-[400px]:px-3.5 text-sm transition-colors ${block ? "flex-1" : ""} ${value === option.value ? "bg-accent-soft font-semibold text-accent-ink" : "text-muted hover:text-ink"}`}
      >
        {option.label}
      </button>
    ))}
  </div>
);
