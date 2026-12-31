import { createPortal } from "react-dom";
import { usePopover } from "../../hooks/usePopover";
import { PeriodStepper } from "./PeriodStepper";

/** Una scelta tra molte, come il selettore del mese: le frecce girano in tondo, l'etichetta apre l'elenco. options: [{ value, label }] */
export function ChoiceStepper({ options, value, onChange, label }) {
  const { open, pos, btnRef, panelRef, toggle, close } = usePopover();
  const i = options.findIndex((o) => o.value === value);
  const vai = (passo) => onChange(options[(i + passo + options.length) % options.length].value);
  return (
    <div role="group" aria-label={label} className="w-full sm:w-auto">
      <PeriodStepper ref={btnRef} label={options[i].label} onPrev={() => vai(-1)} onNext={() => vai(1)} onPick={toggle} open={open}
        prevLabel={`${label} precedente`} nextLabel={`${label} successivo`} pickTitle="Apri l'elenco" />
      {open && createPortal(
        <div ref={panelRef} role="group" aria-label={label} className="fixed z-[110] grid w-72 grid-cols-2 gap-2 rounded-2xl border border-edge bg-card p-3 shadow-raised" style={{ top: pos.top, left: pos.left, animation: "popIn .2s cubic-bezier(.22,1,.36,1) both" }}>
          {options.map((o) => (
            <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => { onChange(o.value); close(); }} className={`rounded-full py-3 text-sm transition active:scale-95 ${o.value === value ? "bg-accent font-semibold text-on-accent" : "text-ink hover:bg-field-muted"}`}>{o.label}</button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}
