import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

// il bersaglio arriva a 44px senza alzare il controllo
const ARROW = "relative after:absolute after:-inset-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-field-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

/** Mese o anno precedente/successivo. Con onPick l'etichetta apre un pannello. compact: due affiancati, sul telefono o ("sempre") in una finestra. */
export const PeriodStepper = ({ label, onPrev, onNext, prevDisabled, nextDisabled, onPick, open, ref, compact, className = "", prevLabel = "Periodo precedente", nextLabel = "Periodo successivo", pickTitle = "Apri il calendario" }) => (
  <div ref={ref} className={`flex max-w-full items-center gap-1 rounded-full bg-card p-1 ring-1 ring-inset ring-line ${className}`}>
    <button type="button" onClick={onPrev} disabled={prevDisabled} aria-label={prevLabel} className={`${ARROW} ${compact ? "max-[359px]:w-6" : ""}`}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
    {onPick ? (
      <button type="button" onClick={onPick} aria-expanded={open} title={pickTitle} className={`relative after:absolute after:inset-x-0 after:-inset-y-1.5 flex min-h-8 flex-1 items-center justify-center gap-1 rounded-full ${compact === "sempre" ? "min-w-0 px-0" : "min-w-[min(9.5rem,45vw)] whitespace-normal! px-3"} text-sm font-semibold text-ink transition-colors ${compact === true ? "max-sm:min-w-0 max-sm:px-0" : ""} ${open ? "bg-field-muted" : "hover:bg-field-muted"}`}>
        {label}<ChevronDown className={`h-4 w-4 shrink-0 text-muted ${compact ? "max-[359px]:hidden" : ""}`} aria-hidden="true" />
      </button>
    ) : (
      <span className="min-w-[4.5rem] flex-1 text-center text-sm font-semibold tabular-nums text-ink">{label}</span>
    )}
    <button type="button" onClick={onNext} disabled={nextDisabled} aria-label={nextLabel} className={`${ARROW} ${compact ? "max-[359px]:w-6" : ""}`}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
  </div>
);
