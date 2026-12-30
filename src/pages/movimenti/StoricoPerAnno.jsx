import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { BtnGhost } from "../../components/ui/Buttons";
import { Card } from "../../components/ui/Card";
import { TxList } from "../../components/shared/TxList";
import { eur, labelMk } from "../../utils/helpers";
import { groupByYear } from "../../utils/finance";

const nomeMese = (mk) => labelMk(mk).split(" ")[0];
// il titolo si ferma sotto la sfumatura di iOS (--clear-top), tolto il margine sopra la pagina.
// Il tratto che resta sopra lo copre `before`: finché il titolo è in cima, lo taglia il riquadro
const FISSO = "sticky top-[calc(var(--clear-top)-var(--safe-area-top)-1.5rem)] z-10 bg-card before:absolute before:inset-x-0 before:bottom-full before:h-(--clear-top) before:bg-card md:top-[calc(var(--clear-top)-max(2rem,var(--safe-area-top)))]";

const Saldo = ({ value, className = "" }) => (
  <span className={`shrink-0 font-semibold tabular-nums ${value > 0 ? "text-up" : value < 0 ? "text-down" : "text-muted"} ${className}`}>
    {value > 0 ? "+" : value < 0 ? "−" : ""}{eur(Math.abs(value))}
  </span>
);

const Freccia = ({ open }) => <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />;

/** Un anno in un riquadro suo. `clip` e non `hidden`: il titolo deve restare agganciato in alto. */
const Riquadro = ({ children }) => (
  <section>
    <Card className="overflow-clip">{children}</Card>
  </section>
);

/** Titolo dell'anno con i suoi totali. Senza `onToggle` non si richiude. */
function TitoloAnno({ anno, open, onToggle, disabled }) {
  const contenuto = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-display text-2xl text-ink">
          {onToggle && <Freccia open={open} />}
          {anno.year}
        </span>
        <Saldo value={anno.saldo} className="text-lg" />
      </span>
      <span className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted">
        <span>Spese {eur(anno.spese)}</span>
        {anno.investito > 0 && <span>Investito {eur(anno.investito)}</span>}
        <span>Entrate {eur(anno.entrate)}</span>
      </span>
    </>
  );
  return (
    <h2 className={`${FISSO} px-4 py-3 ${open === false ? "" : "border-b border-line"}`}>
      {onToggle ? (
        <button type="button" aria-expanded={open} disabled={disabled} onClick={onToggle} className="block w-full text-left">{contenuto}</button>
      ) : contenuto}
    </h2>
  );
}

/** I movimenti divisi per anno: a mesi richiudibili, oppure in un elenco continuo. */
export function StoricoPerAnno({ view, filtered, searching, nowMk, limit, onMore, catById, accById, onEdit, selected }) {
  const [toggled, setToggled] = useState({});
  const [wasSearching, setWasSearching] = useState(searching);
  // svuotata la ricerca si torna all'apertura di partenza
  if (wasSearching !== searching) {
    setWasSearching(searching);
    if (!searching) setToggled({});
  }

  const years = groupByYear(filtered, catById);
  const lists = { catById, accById, onEdit, selected };

  if (view === "lista") {
    const totals = new Map(years.map((y) => [y.year, y]));
    const visible = filtered.slice(0, limit);
    return (
      <div className="space-y-4">
        {groupByYear(visible, catById).map((y) => (
          <Riquadro key={y.year}>
            <TitoloAnno anno={totals.get(y.year)} />
            <div className="p-4">
              <TxList txs={y.months.flatMap((m) => m.list)} {...lists} />
            </div>
          </Riquadro>
        ))}
        {filtered.length > visible.length && <BtnGhost onClick={onMore} className="w-full">Mostra altri {Math.min(100, filtered.length - visible.length)}</BtnGhost>}
      </div>
    );
  }

  const currentYear = Number(nowMk.slice(0, 4));
  // l'anno in corso, o il più recente già iniziato se non ha movimenti
  const openYear = (years.find((y) => y.year <= currentYear) || years.at(-1))?.year;
  const onlyMonth = years.length === 1 && years[0].months.length === 1;
  const isOpen = (key, byDefault) => searching || (toggled[key] ?? byDefault);
  const toggle = (key, open) => () => setToggled((t) => ({ ...t, [key]: !open }));

  return (
    <div className="space-y-4">
      {years.map((y) => {
        const yearOpen = isOpen(y.year, y.year === openYear || years.length === 1);
        return (
          <Riquadro key={y.year}>
            <TitoloAnno anno={y} open={yearOpen} onToggle={toggle(y.year, yearOpen)} disabled={searching} />
            {yearOpen && (
              <div className="divide-y divide-line">
                {y.months.map((m) => {
                  const open = isOpen(m.mk, m.mk === nowMk || onlyMonth);
                  return (
                    <div key={m.mk} className="px-4">
                      <button type="button" aria-expanded={open} disabled={searching} onClick={toggle(m.mk, open)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left">
                        <span className="flex items-center gap-2 font-display text-lg text-ink">
                          <Freccia open={open} />
                          {nomeMese(m.mk)}
                        </span>
                        <Saldo value={m.saldo} className="text-body" />
                      </button>
                      {open && (
                        <div className="pb-3" style={{ animation: "fadeIn .2s ease-out" }}>
                          <TxList txs={m.list} {...lists} />
                          <p className="mt-2 border-t border-line pt-2 text-right text-xs text-muted">
                            Totale {nomeMese(m.mk)}: <b className="text-ink">{eur(m.spese)}</b> di spese{m.investito > 0 ? `, ${eur(m.investito)} investiti` : ""}{m.entrate > 0 ? `, ${eur(m.entrate)} di entrate` : ""}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Riquadro>
        );
      })}
    </div>
  );
}
