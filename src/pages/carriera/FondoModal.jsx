import { useState } from "react";
import { addMonthsMk, conA, eur, labelMk, todayISO } from "../../utils/helpers";
import { scritto, versamentiCompresi } from "../../utils/tfr";
import { BtnDanger, BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";

/** Il valore letto sul sito del fondo. Il sito non dice quali versamenti comprende: l'app propone fino a che mese. */
export function FondoModal({ fondo, voce, onClose, onSave, onDelete }) {
  const [f, setF] = useState(() => ({
    data: voce?.data || todayISO(),
    valore: voce?.valore ?? "",
    finoA: voce?.finoA || "", // vuoto = quello proposto
    versato: voce?.versato ?? "",
  }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const altre = { ...fondo, letture: fondo.letture.filter((l) => l.id !== voce?.id) };
  const data = f.data || todayISO();
  const proposta = versamentiCompresi(altre, Number(f.valore) || 0, data);
  const finoA = f.finoA || proposta.finoA;
  const mesi = [...new Set([finoA, ...Array.from({ length: 24 }, (_, i) => addMonthsMk(data.slice(0, 7), -i))])].sort().reverse();
  const segno = proposta.salto >= 0 ? "+" : "";
  return (
    <Modal open onClose={onClose} title={voce ? "Modifica il valore letto" : "Aggiorna il fondo pensione"}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Valore della posizione €</Label><Input type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder="0,00" value={f.valore} onChange={(e) => set("valore", e.target.value)} /></div>
          <div><Label>Letto il</Label><Input type="date" required max={todayISO()} value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
        </div>
        <div>
          <Label>Versamenti compresi fino a</Label>
          <Select value={finoA} onChange={(e) => set("finoA", e.target.value)}>
            {mesi.map((mk) => <option key={mk} value={mk}>{labelMk(mk)}</option>)}
          </Select>
          <p className="mt-2 text-xs text-muted">
            {proposta.salto !== null && Number(f.valore) > 0
              ? `Dall'ultima lettura ${segno}${eur(proposta.salto)}. ${!fondo.contributi.length ? "Senza buste paga non si sa quali versamenti aspettarsi: controlla il mese." : proposta.atteso > 0 ? `Fino ${conA(labelMk(proposta.finoA).toLowerCase())} erano attesi versamenti per ${eur(proposta.atteso)}.` : "Troppo poco per un nuovo versamento: di solito vuol dire che non è ancora arrivato."}`
              : "Le aziende versano di solito ogni trimestre, dopo che è finito. Quello che manca resta «in arrivo»."}
          </p>
        </div>
        <div>
          <Label>Totale versato fino ad allora €</Label>
          <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Facoltativo" value={f.versato} onChange={(e) => set("versato", e.target.value)} />
          <p className="mt-2 text-xs text-muted">Lo trovi nella comunicazione annuale del fondo. Serve se hai aderito prima delle buste inserite qui; altrimenti lo calcola l&apos;app.</p>
        </div>
      </div>
      <div className="modal-actions mt-6 flex justify-end gap-3">
        {voce && <BtnDanger onClick={onDelete} className="mr-auto">Elimina</BtnDanger>}
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => onSave({ data, finoA, valore: Number(f.valore), versato: scritto(f.versato) ? Number(f.versato) : null })}>Salva</BtnPrimary>
      </div>
    </Modal>
  );
}
