/** Numeri affiancati in un solo pannello. items: [{ label, value, tone, hint }] */
export const StatGroup = ({ items, className = "grid-cols-2 lg:grid-cols-4" }) => (
  <dl className={`grid gap-px overflow-hidden rounded-2xl border border-line bg-line bg-clip-padding shadow-card ${className.includes("grid-cols-2") ? "[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1" : ""} ${className}`}>
    {items.map((item) => (
      <div key={item.label} className="fit-box min-w-0 bg-card p-4 [--fit-max:1.375rem]">
        <dt className="text-sm text-muted">{item.label}</dt>
        <dd className={`fit-amount mt-1 font-display tabular-nums ${item.tone || "text-ink"}`}>{item.value}</dd>
        {item.hint && <dd className="mt-1 text-xs text-muted">{item.hint}</dd>}
      </div>
    ))}
  </dl>
);
