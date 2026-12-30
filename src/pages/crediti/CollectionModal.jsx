import { useState } from "react";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { eur, todayISO } from "../../utils/helpers";
import { cents } from "../../utils/finance";

export function CollectionModal({ credit, accounts, proposto, contoSpesa, nomeConto, onClose, onSave }) {
  const remaining = credit ? Math.max(0, cents(credit.importo - credit.riscosso)) : 0;
  const [form, setForm] = useState(() => ({
    importo: remaining || "",
    data: todayISO(),
    conto: proposto,
  }));
  if (!credit) return null;
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = (event) => {
    event.preventDefault();
    const amount = Number(form.importo);
    if ((!credit.movimentoId && !form.conto) || amount <= 0 || !form.data) return;
    onSave({ ...form, importo: amount });
  };
  return (
    <Modal open onClose={onClose} title={`Rimborso da ${credit.persona}`}>
      {credit.movimentoId || accounts.length ? (
        <form onSubmit={save} className="space-y-4">
          <p className="text-xs text-muted">Residuo da ricevere: <span className="text-ink">{eur(remaining)}</span></p>
          <div><Label>Importo ricevuto €</Label><Input required type="number" min="0.01" step="0.01" value={form.importo} onChange={(event) => set("importo", event.target.value)} /></div>
          <div><Label>Data</Label><Input required type="date" value={form.data} onChange={(event) => set("data", event.target.value)} /></div>
          {accounts.length > 0 && <div><Label>Accredita su</Label><Select required value={form.conto} onChange={(event) => set("conto", event.target.value)}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.nome}</option>)}</Select></div>}
          {credit.movimentoId && (
            <p className="text-xs text-accent-ink">
              L'importo ridurrà la spesa collegata
              {form.conto && form.conto !== contoSpesa && ` e un trasferimento sposterà i soldi da ${nomeConto(contoSpesa)} a ${nomeConto(form.conto)}`}
              ; l'eventuale eccedenza sarà registrata come entrata "Arrotondamento Credito".
            </p>
          )}
          <div className="modal-actions flex justify-end gap-2 pt-2">
            <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
            <BtnPrimary type="submit">Registra rimborso</BtnPrimary>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink">Aggiungi un conto prima di registrare il rimborso nei movimenti.</p>
          <div className="modal-actions flex justify-end"><BtnGhost onClick={onClose}>Chiudi</BtnGhost></div>
        </div>
      )}
    </Modal>
  );
}

export function BulkCollectionModal({ person, accounts, proposto, contoSpesa, nomeConto, onClose, onSave }) {
  // vuoto = ogni credito sul conto chiesto nel promemoria
  const [form, setForm] = useState(() => ({ data: todayISO(), conto: "" }));
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const hasUnlinkedCredits = person.credits.some((credit) => !credit.movimentoId);
  const total = person.credits.reduce(
    (sum, credit) => sum + Math.max(0, credit.importo - credit.riscosso),
    0,
  );

  const dove = (credit) => {
    const conto = form.conto || proposto(credit);
    if (!credit.movimentoId) return `Entrata su ${nomeConto(conto)}`;
    return conto === contoSpesa(credit)
      ? `Riduce la spesa, resta su ${nomeConto(conto)}`
      : `Riduce la spesa, trasferimento da ${nomeConto(contoSpesa(credit))} a ${nomeConto(conto)}`;
  };

  const save = (event) => {
    event.preventDefault();
    if (!form.data || (hasUnlinkedCredits && !accounts.length)) return;
    onSave(form);
  };

  return (
    <Modal open onClose={onClose} title={`Rimborsi di ${person.name}`}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <p className="text-sm text-ink">
            Registra i {person.count} crediti aperti usando il residuo esatto di ciascuno.
          </p>
          <p className="mt-1 text-xs text-muted">
            Totale da registrare: <span className="font-semibold text-ink">{eur(total)}</span>. Non verranno create eccedenze.
          </p>
        </div>
        <div className="space-y-2 rounded-xl border border-line bg-raised p-3">
          {person.credits.map((credit) => (
            <div key={credit.id} className="flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="truncate text-ink">{credit.descrizione || "Credito personale"}</p>
                {accounts.length > 0 && <p className="text-xs text-muted">{dove(credit)}</p>}
              </div>
              <p className="shrink-0 tabular-nums text-ink">
                {eur(Math.max(0, credit.importo - credit.riscosso))}
              </p>
            </div>
          ))}
        </div>
        <div>
          <Label>Data del rimborso</Label>
          <Input required type="date" value={form.data} onChange={(event) => set("data", event.target.value)} />
        </div>
        {accounts.length > 0 && (
          <div>
            <Label>Accredita su</Label>
            <Select value={form.conto} onChange={(event) => set("conto", event.target.value)}>
              <option value="">Il conto indicato su ogni credito</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>{account.nome}</option>
              ))}
            </Select>
          </div>
        )}
        {hasUnlinkedCredits && !accounts.length && (
          <p role="alert" className="text-sm text-down">
            Aggiungi un conto prima di registrare i rimborsi non collegati.
          </p>
        )}
        <div className="modal-actions flex justify-end gap-2 pt-2">
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit" disabled={hasUnlinkedCredits && !accounts.length}>
            Registra tutti i rimborsi
          </BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
