import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** Campi secondari, richiusi. La freccia serve: `flex` sul summary toglie il triangolino del browser. */
export function Dettagli({ label, open, className = "", children }) {
  // aperto o no si decide quando compare: se seguisse i campi, svuotarne uno lo richiuderebbe sotto le dita
  const [iniziale] = useState(open);
  return (
    <details open={iniziale || undefined} className={`group ${className}`}>
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl text-sm text-muted hover:text-ink">
        <span className="min-w-0">{label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}
