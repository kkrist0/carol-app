import { useState, useEffect } from "react";
import { monthKey, parseMk, mkOf } from "../../utils/helpers";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { MESI } from "../../config/constants";

export function TfrModal({ open, voce, onClose, onSave }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const timer = setTimeout(() => {
    const v = voce || {};
    setF({
      mese: v.mese || monthKey(new Date()),
      maturato: v.maturato ?? "",
      rivalutazione: v.rivalutazione ?? "",
      anticipo: v.anticipo ?? "",
      liquidazione: v.liquidazione ?? "",
      note: v.note || "",
    });
  }, 0);
  return () => clearTimeout(timer);
}, [open, voce]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const { y, m } = parseMk(f.mese);
  return (
    <Modal open={open} onClose={onClose} title="TFR del mese">
      <p className="text-xs text-muted mb-4">
        Quello che scrivi qui sostituisce il calcolo automatico per questo mese.
      </p>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Mese</Label>
            <Select
              value={m}
              onChange={(e) => set("mese", mkOf(y, Number(e.target.value)))}
            >
              {MESI.map((l, i) => (
                <option key={i} value={i}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Anno</Label>
            <Select
              value={y}
              onChange={(e) => set("mese", mkOf(Number(e.target.value), m))}
            >
              {Array.from(
                { length: 12 },
                (_, i) => new Date().getFullYear() - 8 + i
              ).map((yy) => (
                <option key={yy} value={yy}>
                  {yy}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div
          className="grid grid-cols-2 gap-4"
          data-modal-invalid={String(![f.maturato, f.rivalutazione, f.anticipo, f.liquidazione].some((value) => String(value).trim()))}
          data-modal-message="Inserisci almeno un importo relativo al TFR."
        >
          <div>
            <Label>Maturato €</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.maturato}
              onChange={(e) => set("maturato", e.target.value)}
            />
          </div>
          <div>
            <Label>Rivalutazione €</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.rivalutazione}
              onChange={(e) => set("rivalutazione", e.target.value)}
            />
          </div>
          <div>
            <Label>Anticipo richiesto €</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.anticipo}
              onChange={(e) => set("anticipo", e.target.value)}
            />
          </div>
          <div>
            <Label>Liquidazione €</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.liquidazione}
              onChange={(e) => set("liquidazione", e.target.value)}
            />
          </div>
        </div>
        <div>
          <Label>Note</Label>
          <Input
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="es. anticipo per acquisto casa"
          />
        </div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() =>
            onSave({
              mese: f.mese,
              maturato: Number(f.maturato) || 0,
              rivalutazione: Number(f.rivalutazione) || 0,
              anticipo: Number(f.anticipo) || 0,
              liquidazione: Number(f.liquidazione) || 0,
              note: f.note,
            })
          }
        >
          Salva
        </BtnPrimary>
      </div>
    </Modal>
  );
}
