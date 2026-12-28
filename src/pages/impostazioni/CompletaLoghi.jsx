import { useState } from "react";
import Modal from "../../components/ui/Modal";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { CompanyLogo } from "../../components/shared/CompanyLogo";
import { applyLogos } from "../../utils/companies";

/** Proposta dei loghi per i movimenti che non ne hanno: si spunta per compagnia e si conferma. */
export function CompletaLoghi({ proposte, onClose, update, manualBackup, notify }) {
  const [esclusi, setEsclusi] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const scelte = proposte.filter((p) => !esclusi.has(p.compagnia));
  const totale = scelte.reduce((s, p) => s + p.ids.length, 0);

  const toggle = (nome) => setEsclusi((prev) => {
    const next = new Set(prev);
    if (!next.delete(nome)) next.add(nome);
    return next;
  });

  const confirm = async () => {
    setBusy(true);
    try {
      // senza backup non si modifica nulla
      if (!(await manualBackup())) return;
      update((d) => applyLogos(d, scelte));
      notify(`${totale} ${totale === 1 ? "logo aggiunto" : "loghi aggiunti"}`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Completa i loghi">
      <p className="mb-3 text-sm text-muted">
        Questi movimenti hanno nella descrizione il nome di un’azienda. Togli la spunta a quelle sbagliate: cambia solo il logo.
      </p>
      <ul className="space-y-2">
        {proposte.map((p) => (
          <li key={p.compagnia}>
            <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-line bg-raised p-3">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-(--accent)" checked={!esclusi.has(p.compagnia)} onChange={() => toggle(p.compagnia)} />
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-field-muted">
                <CompanyLogo name={p.compagnia} alt="" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[15px] text-ink">{p.compagnia}</span>
                  <span className="shrink-0 text-xs text-muted">{p.ids.length} {p.ids.length === 1 ? "movimento" : "movimenti"}</span>
                </span>
                <span className="block truncate text-xs text-muted">{p.descrizioni.slice(0, 4).join(", ")}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="modal-actions mt-6 flex justify-end gap-3">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={confirm} disabled={busy || !totale}>Aggiungi {totale} {totale === 1 ? "logo" : "loghi"}</BtnPrimary>
      </div>
    </Modal>
  );
}
