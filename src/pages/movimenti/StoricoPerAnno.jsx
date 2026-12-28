import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { BtnGhost } from "../../components/ui/Buttons";
import { Card } from "../../components/ui/Card";
import { TxList } from "../../components/shared/TxList";
import { eur, labelMk } from "../../utils/helpers";
import { groupByYear } from "../../utils/finance";

const nomeMese = (mk) => labelMk(mk).split(" ")[0];
// il margine sopra la pagina va tolto, altrimenti il titolo si ferma più in basso del bordo
const FISSO = "sticky top-[-1.5rem] z-10 bg-page md:top-[-2rem]";

const Saldo = ({ value, className = "" }) => (
  <span className={`shrink-0 font-semibold tabular-nums ${value > 0 ? "text-up" : value < 0 ? "text-down" : "text-muted"} ${className}`}>
    {value > 0 ? "+" : value < 0 ? "−" : ""}{eur(Math.abs(value))}
  </span>
);

const Freccia = ({ open }) => <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />;

/** Titolo dell'anno con i suoi totali. Senza `onToggle` non si richiude. */
function TitoloAnno({ anno, open, onToggle, disabled }) {
  const contenuto = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-display text-2xl text-ink">
          {onToggle && <Freccia open={open} />}
          {anno.year}
        </span>
        <Saldo value={anno.saldo} className="text-[17px]" />
      </span>
      <span className="mt-0.5 flex flex-wrap gap-x-4 text-[13px] text-muted">
        <span>Spese {eur(anno.spese)}</span>
        <span>Entrate {eur(anno.entrate)}</span>
      </span>
    </>
  );
  return (
    <h2 className={`${FISSO} px-4 py-2`}>
      {onToggle ? (
        <button type="button" aria-expanded={open} disabled={disabled} onClick={onToggle} className="block w-full text-left">{contenuto}</button>
      ) : contenuto}
    </h2>
  );
}

/** I movimenti divisi per anno: a mesi richiudibili, oppure in un elenco continuo. */
export function StoricoPerAnno({ view, filtered, searching, nowMk, limit, onMore, catById, accById, onEdit }) {
  const [toggled, setToggled] = useState({});
  const [wasSearching, setWasSearching] = useState(searching);
  // svuotata la ricerca si torna all'apertura di partenza
  if (wasSearching !== searching) {
    setWasSearching(searching);
    if (!searching) setToggled({});
  }

  const years = groupByYear(filtered);
  const lists = { catById, accById, onEdit };

  if (view === "lista") {
    const totals = new Map(years.map((y) => [y.year, y]));
    const visible = filtered.slice(0, limit);
    return (
      <div className="space-y-5">
        {groupByYear(visible).map((y) => (
          <section key={y.year}>
            <TitoloAnno anno={totals.get(y.year)} />
            <Card className="p-4">
              <TxList txs={y.months.flatMap((m) => m.list)} {...lists} />
            </Card>
          </section>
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
    <div className="space-y-5">
      {years.map((y) => {
        const yearOpen = isOpen(y.year, y.year === openYear || years.length === 1);
        return (
          <section key={y.year}>
            <TitoloAnno anno={y} open={yearOpen} onToggle={toggle(y.year, yearOpen)} disabled={searching} />
            {yearOpen && (
              <Card className="divide-y divide-line">
                {y.months.map((m) => {
                  const open = isOpen(m.mk, m.mk === nowMk || onlyMonth);
                  return (
                    <div key={m.mk} className="px-4">
                      <button type="button" aria-expanded={open} disabled={searching} onClick={toggle(m.mk, open)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left">
                        <span className="flex items-center gap-2 font-display text-[17px] text-ink">
                          <Freccia open={open} />
                          {nomeMese(m.mk)}
                        </span>
                        <Saldo value={m.saldo} className="text-[15px]" />
                      </button>
                      {open && (
                        <div className="pb-3" style={{ animation: "fadeIn .2s ease-out" }}>
                          <TxList txs={m.list} {...lists} />
                          <p className="mt-2 border-t border-line pt-2 text-right text-xs text-muted">
                            Totale {nomeMese(m.mk)}: <b className="text-ink">{eur(m.spese)}</b> di spese{m.entrate > 0 ? ` e ${eur(m.entrate)} di entrate` : ""}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Card>
            )}
          </section>
        );
      })}
    </div>
  );
}
