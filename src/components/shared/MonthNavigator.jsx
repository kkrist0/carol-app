import { useState } from "react";
import { addMonthsMk, monthKey, parseMk, labelMk, mkOf } from "../../utils/helpers";
import { YEAR_MAX, YEAR_MIN, MESI } from "../../config/constants";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePopover } from "../../hooks/usePopover";
import { PeriodStepper } from "../ui/PeriodStepper";

export function MonthNavigator({ value, onChange, max, minYear = YEAR_MIN, compact }) {
  const { open, pos, btnRef, panelRef, toggle, close } = usePopover();
  const [viewY, setViewY] = useState(parseMk(value).y);

  const { m: selM, y: selY } = parseMk(value);
  const nowMk = monthKey(new Date());
  const maxY = max ? parseMk(max).y : YEAR_MAX;
  const breve = `${MESI[selM]} ${selY}`;

  return (
    <>
      <PeriodStepper
        ref={btnRef}
        className="w-full sm:w-auto"
        compact={compact}
        label={compact === "sempre" ? breve : compact ? <><span className="whitespace-nowrap sm:hidden">{breve}</span><span className="max-sm:hidden">{labelMk(value)}</span></> : labelMk(value)}
        onPrev={() => onChange(addMonthsMk(value, -1))}
        onNext={() => onChange(addMonthsMk(value, 1))}
        nextDisabled={Boolean(max && value >= max)}
        onPick={() => { if (!open) setViewY(selY); toggle(); }}
        open={open}
      />
      {open && createPortal(
        <div ref={panelRef} className="fixed z-[110] w-72 rounded-2xl border border-edge bg-card shadow-raised p-3 " style={{ top: pos.top, left: pos.left, animation: "popIn .2s cubic-bezier(.22,1,.36,1) both" }}>
          <div className="mb-4 flex items-center justify-between">
            <button onClick={() => setViewY((y) => Math.max(minYear, y - 1))} disabled={viewY <= minYear} aria-label="Anno precedente" className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-field-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
            <div className="flex gap-1">
              {[viewY - 1, viewY, viewY + 1].filter((y) => y >= minYear && y <= YEAR_MAX).map((y) => (
                <button key={y} onClick={() => setViewY(y)} className={`rounded-full px-3 py-1 text-sm ${y === viewY ? "bg-field-muted font-semibold text-ink" : "text-muted hover:text-ink"}`}>{y}</button>
              ))}
            </div>
            <button onClick={() => setViewY((y) => Math.min(YEAR_MAX, y + 1))} disabled={viewY >= YEAR_MAX || (max && viewY >= maxY)} aria-label="Anno successivo" className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-field-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MESI.map((label, m) => {
              const mk = mkOf(viewY, m);
              const active = m === selM && viewY === selY;
              const isNow = mk === nowMk;
              const isDisabled = max && mk > max;
              return (
                <button key={m} onClick={() => { onChange(mk); close(); }} disabled={isDisabled} className={`rounded-full py-3 text-sm transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-25 ${active ? "bg-accent font-semibold text-on-accent" : isNow ? "border border-accent text-accent-ink" : "text-ink hover:bg-field-muted"}`}>{label}</button>
              );
            })}
          </div>
          <button onClick={() => { onChange(nowMk); close(); }} className="mt-4 w-full rounded-full border border-edge py-2 text-sm text-ink hover:bg-field-muted">Torna a oggi</button>
        </div>,
        document.body
      )}
    </>
  );
}