import { eur } from "../../utils/helpers";
import { CountEur } from "./Typography";

/** Numeri affiancati in un solo pannello. items: [{ label, value, importo, tone, hint }]: con `importo` la cifra scorre, `value` la sostituisce. */
export const StatGroup = ({ items, className = "grid-cols-2 lg:grid-cols-4" }) => (
  <dl className={`grid gap-px overflow-hidden rounded-2xl bg-line shadow-card ${className.includes("grid-cols-2") ? "[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1" : ""} ${className}`}>
    {items.map((item) => (
      <div key={item.label} className="fit-box min-w-0 bg-card p-4 [--fit-max:1.375rem]">
        <dt className="text-sm text-muted">{item.label}</dt>
        {/* oltre il milione le cifre non ci starebbero: si stringe in base a quante sono */}
        <dd style={{ "--fit-cqi": `${Math.min(16, 180 / (item.importo != null ? eur(item.importo) : String(item.value)).length)}cqi` }} className={`fit-amount mt-1 font-display tabular-nums ${item.tone || "text-ink"}`}>{item.value ?? <CountEur value={item.importo} />}</dd>
        {item.hint && <dd className="mt-1 text-xs text-muted">{item.hint}</dd>}
      </div>
    ))}
  </dl>
);
