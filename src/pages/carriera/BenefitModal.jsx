import { useState } from "react";
import { cents } from "../../utils/finance";
import { eur } from "../../utils/helpers";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";

/** Quanto si è usato di un benefit in un anno. L'importo si salva con l'anno: cambiarlo nel contratto non tocca gli anni passati. */
export function BenefitModal({ benefit, anno, onClose, onSave }) {
  const [f, setF] = useState({ importo: benefit.importo, usato: benefit.usato || "" });
  const importo = Number(f.importo) || 0;
  const usato = Number(f.usato) || 0;
  const campo = (k, label, props) => (
    <div>
      <Label>{label}</Label>
      <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0,00" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} {...props} />
    </div>
  );
  return (
    <Modal open onClose={onClose} title={`${benefit.nome} ${anno}`}>
      <div className="grid grid-cols-2 items-end gap-4">
        {campo("importo", "Importo dell'anno €", { required: true })}
        {campo("usato", "Usato finora €", { max: importo, "data-modal-message": "Hai usato più dell'importo dell'anno: controlla le due cifre.", "data-autofocus": true })}
      </div>
      <p className="mt-4 text-sm text-muted">Restano {eur(Math.max(0, cents(importo - usato)))}</p>
      <div className="modal-actions mt-6 flex justify-end gap-3">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => onSave({ importo, usato })}>Salva</BtnPrimary>
      </div>
    </Modal>
  );
}
