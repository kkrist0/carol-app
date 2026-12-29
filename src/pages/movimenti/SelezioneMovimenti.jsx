import { useState } from "react";
import { X } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { recategorize } from "../../utils/finance";
import { getCategoryGroups } from "../../utils/helpers";

const quanti = (n) => `${n} ${n === 1 ? "movimento" : "movimenti"}`;

/** Barra di selezione: cambia la categoria a più movimenti insieme (dopo un import, per esempio). */
export function SelezioneMovimenti({ scelti, setScelti, filtered, data, update, notify }) {
  const [open, setOpen] = useState(false);
  const [categoria, setCategoria] = useState("");

  // quello che i filtri nascondono non si tocca
  const visibili = filtered.filter((t) => t.tipo !== "trasferimento");
  const presi = visibili.filter((t) => scelti.has(t.id));
  const tipi = new Set(presi.map((t) => t.tipo));
  const categorie = data.categories
    .filter((c) => tipi.has(getCategoryGroups(c).includes("Entrate") ? "entrata" : "spesa"))
    .sort((a, b) => a.ordine - b.ordine);
  const cat = categorie.find((c) => c.id === categoria);
  const cambiano = cat ? presi.filter((t) => t.tipo === (getCategoryGroups(cat).includes("Entrate") ? "entrata" : "spesa")).length : 0;

  const applica = () => {
    if (!cat) return;
    const ids = new Set(presi.map((t) => t.id));
    let prima = [];
    update((d) => {
      prima = recategorize(d.transactions, ids, cat);
      return d;
    });
    setScelti(null);
    notify(`${quanti(cambiano)} in ${cat.nome}`, {
      undo: () => update((d) => {
        const vecchi = new Map(prima.map((t) => [t.id, t]));
        d.transactions = d.transactions.map((t) => vecchi.get(t.id) || t);
        return d;
      }),
    });
  };

  return (
    <>
      {/* spazio in più in fondo, altrimenti la barra copre le ultime righe */}
      <div aria-hidden="true" className="h-16" />
      <div className="selection-bar flex items-center gap-1 rounded-full min-[360px]:gap-2 border border-edge bg-raised shadow-raised py-2 pl-2 pr-2 text-sm text-ink">
        <button type="button" onClick={() => setScelti(null)} aria-label="Fine selezione" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums" role="status">{presi.length} scelti</span>
        {presi.length < visibili.length && (
          <button type="button" onClick={() => setScelti(new Set(visibili.map((t) => t.id)))} className="min-h-11 shrink-0 whitespace-nowrap rounded-full px-2 font-semibold text-accent-ink">
            Tutti<span className="max-[359px]:hidden">&nbsp;({visibili.length})</span>
          </button>
        )}
        <BtnPrimary onClick={() => { setCategoria(""); setOpen(true); }} disabled={!presi.length} className="shrink-0">Categoria</BtnPrimary>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Cambia categoria">
        <Label>Nuova categoria</Label>
        <Select data-autofocus aria-label="Nuova categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Seleziona categoria...</option>
          {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Select>
        <p className="mt-2 text-sm text-muted">
          {cat && cambiano < presi.length
            ? `Cambiano ${quanti(cambiano)} su ${presi.length}: gli altri sono ${getCategoryGroups(cat).includes("Entrate") ? "spese" : "entrate"}.`
            : "La sottocategoria viene tolta. Puoi annullare subito dopo."}
        </p>
        <div className="modal-actions mt-6 flex justify-end gap-2">
          <BtnGhost onClick={() => setOpen(false)}>Annulla</BtnGhost>
          <BtnPrimary onClick={() => { applica(); setOpen(false); }} disabled={!cat}>Cambia {cat ? quanti(cambiano) : ""}</BtnPrimary>
        </div>
      </Modal>
    </>
  );
}
