import { useState } from "react";
import { ListFilter, Search, X } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { Segmented } from "../../components/ui/Segmented";
import { PeriodStepper } from "../../components/ui/PeriodStepper";
import { MonthNavigator } from "../../components/shared/MonthNavigator";
import { YEAR_MAX } from "../../config/constants";
import { labelMk, labelMkShort } from "../../utils/helpers";

const PERIODI = [{ value: "tutto", label: "Tutto" }, { value: "mese", label: "Mese" }, { value: "anno", label: "Anno" }, { value: "intervallo", label: "Intervallo" }];
const TIPI = [{ value: "", label: "Tutti" }, { value: "spesa", label: "Spese" }, { value: "entrata", label: "Entrate" }, { value: "trasferimento", label: "Trasferimenti" }];
const NOMI_TIPO = { spesa: "Spese", entrata: "Entrate", trasferimento: "Trasferimenti" };
// quattro voci non stanno in fila sugli schermi stretti: vanno su due righe
const DUE_RIGHE = "max-[399px]:!grid max-[399px]:grid-cols-2 max-[399px]:!rounded-2xl";

/** Ricerca sempre visibile, gli altri filtri in un pannello; quelli attivi si tolgono dalle pillole. */
export function FiltriMovimenti({ q, setQ, filtri, set, azzera, data, minYear, count }) {
  const [open, setOpen] = useState(false);
  const { pmode, pMk, pYear, pFrom, pTo, fTipo, fCat, fSub, fConto } = filtri;
  // quella già scelta resta nell'elenco anche se nel frattempo è stata tolta dalla categoria
  const sottocategorie = [...new Set([...(data.categories.find((c) => c.id === fCat)?.sottocategorie || []), fSub])].filter(Boolean);
  const [da, a] = pFrom > pTo ? [pTo, pFrom] : [pFrom, pTo];

  const attivi = [
    pmode !== "tutto" && {
      key: "periodo",
      label: pmode === "mese" ? labelMk(pMk) : pmode === "anno" ? String(pYear) : `${labelMkShort(da)} – ${labelMkShort(a)}`,
      reset: { pmode: "tutto" },
    },
    fTipo && { key: "tipo", label: NOMI_TIPO[fTipo], reset: { fTipo: "" } },
    fCat && { key: "categoria", label: data.categories.find((c) => c.id === fCat)?.nome || "Categoria", reset: { fCat: "", fSub: "" } },
    fSub && { key: "sottocategoria", label: fSub, reset: { fSub: "" } },
    fConto && { key: "conto", label: data.accounts.find((c) => c.id === fConto)?.nome || "Conto", reset: { fConto: "" } },
  ].filter(Boolean);

  return (
    /* sul telefono sta sotto il titolo alla stessa distanza (12px) dei comandi delle altre testate */
    <div className="mb-4 max-sm:-mt-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input aria-label="Cerca movimenti" placeholder="Cerca…" value={q} onChange={(e) => setQ(e.target.value)} className="!h-10 !pl-10 !pr-10" />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Cancella la ricerca" className="absolute right-0 top-0 grid h-10 w-10 place-items-center rounded-full text-muted hover:text-ink">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <BtnGhost onClick={() => setOpen(true)} aria-haspopup="dialog" className={`shrink-0 ${attivi.length ? "!border-accent !text-accent-ink" : ""}`}>
          <ListFilter className="h-4 w-4" aria-hidden="true" />Filtri
          {attivi.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-on-accent">{attivi.length}</span>}
        </BtnGhost>
      </div>

      {attivi.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {attivi.map((f) => (
            <button key={f.key} type="button" onClick={() => set(f.reset)} aria-label={`Togli il filtro ${f.label}`} className="flex min-h-9 max-w-full items-center gap-2 rounded-full bg-accent-soft pl-3 pr-3 text-sm font-semibold text-accent-ink">
              <span className="truncate">{f.label}</span>
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {attivi.length > 1 && <button type="button" onClick={azzera} className="min-h-9 rounded-full px-2 text-sm text-muted hover:text-ink">Azzera</button>}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Filtri" giaSalvato>
        <div className="space-y-4">
          <div>
            <Label>Periodo</Label>
            <Segmented label="Periodo" block value={pmode} onChange={(value) => set({ pmode: value })} options={PERIODI} className={DUE_RIGHE} />
            {pmode === "mese" && <div className="mt-2"><MonthNavigator value={pMk} onChange={(value) => set({ pMk: value })} minYear={minYear} /></div>}
            {pmode === "anno" && (
              <PeriodStepper
                className="mt-2 w-fit"
                label={pYear}
                onPrev={() => set({ pYear: Math.max(minYear, pYear - 1) })}
                onNext={() => set({ pYear: Math.min(YEAR_MAX, pYear + 1) })}
                prevDisabled={pYear <= minYear}
                nextDisabled={pYear >= YEAR_MAX}
              />
            )}
            {pmode === "intervallo" && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div role="group" aria-label="Mese di inizio"><MonthNavigator compact="sempre" value={pFrom} onChange={(value) => set({ pFrom: value })} minYear={minYear} /></div>
                <div role="group" aria-label="Mese di fine"><MonthNavigator compact="sempre" value={pTo} onChange={(value) => set({ pTo: value })} minYear={minYear} /></div>
              </div>
            )}
          </div>
          <div>
            <Label>Tipo</Label>
            <Segmented label="Tipo" block value={fTipo} onChange={(value) => set({ fTipo: value })} options={TIPI} className={`${DUE_RIGHE} [&_button]:flex-auto`} />
          </div>
          <div>
            <Label>Categoria</Label>
            <Select aria-label="Categoria" value={fCat} onChange={(e) => set({ fCat: e.target.value, fSub: "" })}>
              <option value="">Tutte le categorie</option>
              {[...data.categories].sort((x, y) => x.ordine - y.ordine).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
          </div>
          <div>
            <Label>Sottocategoria</Label>
            <Select aria-label="Sottocategoria" disabled={!sottocategorie.length} value={fSub} onChange={(e) => set({ fSub: e.target.value })}>
              <option value="">Tutte le sottocategorie</option>
              {sottocategorie.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
          <div>
            <Label>Conto</Label>
            <Select aria-label="Conto" value={fConto} onChange={(e) => set({ fConto: e.target.value })}>
              <option value="">Tutti i conti</option>
              {data.accounts.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.archiviato ? " (archiviato)" : ""}</option>)}
            </Select>
          </div>
        </div>
        <div className="modal-actions mt-6 flex justify-end gap-2">
          <BtnGhost onClick={azzera} disabled={!attivi.length}>Azzera</BtnGhost>
          <BtnPrimary onClick={() => setOpen(false)}>Mostra {count} {count === 1 ? "movimento" : "movimenti"}</BtnPrimary>
        </div>
      </Modal>
    </div>
  );
}
