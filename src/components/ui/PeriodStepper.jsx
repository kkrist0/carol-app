import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

const ARROW = "grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-field-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

/** Mese o anno precedente/successivo. Con onPick l'etichetta apre un calendario. */
export const PeriodStepper = ({ label, onPrev, onNext, prevDisabled, nextDisabled, onPick, open, ref, className = "" }) => (
  <div ref={ref} className={`flex items-center gap-1 rounded-full border border-line bg-card p-1 ${className}`}>
    <button type="button" onClick={onPrev} disabled={prevDisabled} aria-label="Periodo precedente" className={ARROW}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
    {onPick ? (
      <button type="button" onClick={onPick} aria-expanded={open} title="Apri il calendario" className={`flex min-h-9 min-w-[9.5rem] flex-1 items-center justify-center gap-1 rounded-full px-3 text-sm font-semibold text-ink transition-colors ${open ? "bg-field-muted" : "hover:bg-field-muted"}`}>
        {label}<ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
      </button>
    ) : (
      <span className="min-w-[4.5rem] flex-1 text-center text-sm font-semibold tabular-nums text-ink">{label}</span>
    )}
    <button type="button" onClick={onNext} disabled={nextDisabled} aria-label="Periodo successivo" className={ARROW}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
  </div>
);
