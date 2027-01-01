import { useState } from "react";
import { eur } from "../../utils/helpers";
import { cents } from "../../utils/finance";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Interruttore, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";

export function GeneraAnnoModal({ anno, jobs, jobAttivo, onClose, onGenera }) {
  const [f, setF] = useState(() => ({
    jobId: jobAttivo?.id || "",
    ral: jobAttivo?.ral || "",
    mensilita: jobAttivo?.mensilita || 14,
    netto: jobAttivo?.netto || "",
    sovrascrivi: false,
  }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const lordoMese = (Number(f.ral) || 0) / (Number(f.mensilita) || 1);
  return (
    <Modal open onClose={onClose} title={`Compila il ${anno}`}>
      <p className="text-xs text-muted mb-4">
        Crea in un colpo solo le buste paga dei mesi in cui il contratto è attivo, fino a oggi. Restano tutte modificabili:
        quelle che hai già inserito a mano non vengono toccate.
      </p>
      <div className="space-y-4">
        {jobs.length > 1 && (
          <div>
            <Label>Contratto</Label>
            <Select
              value={f.jobId}
              onChange={(e) => set("jobId", e.target.value)}
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.azienda}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>RAL €</Label>
            <Input
              required
              min="0.01"
              step="0.01"
              type="number"
              inputMode="decimal"
              placeholder="es. 34000"
              value={f.ral}
              onChange={(e) => set("ral", e.target.value)}
            />
          </div>
          <div>
            <Label>Mensilità</Label>
            <Select
              value={f.mensilita}
              onChange={(e) => set("mensilita", Number(e.target.value))}
            >
              {[12, 13, 14, 15, 16].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label>Netto medio mensile €</Label>
          <Input
            required
            min="0.01"
            step="0.01"
            max={lordoMese > 0 ? cents(lordoMese) : undefined}
            data-modal-message="Scrivi il netto di un mese: serve a calcolare le trattenute e non può superare il lordo."
            type="number"
            inputMode="decimal"
            placeholder="es. 1850"
            value={f.netto}
            onChange={(e) => set("netto", e.target.value)}
          />
        </div>
        <div className="rounded-xl bg-raised border border-line p-3 text-xs text-muted space-y-1">
          <div className="flex justify-between">
            <span>Lordo per mensilità</span>
            <b className="text-ink tabular-nums">{eur(lordoMese)}</b>
          </div>
          {Number(f.mensilita) >= 13 && (
            <div className="flex justify-between">
              <span>Tredicesima netta a dicembre</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
          {Number(f.mensilita) >= 14 && (
            <div className="flex justify-between">
              <span>Quattordicesima netta a giugno</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
        </div>
        <Interruttore checked={f.sovrascrivi} onChange={(v) => set("sovrascrivi", v)} pericolo>
          Sovrascrivi anche i mesi che ho modificato a mano
        </Interruttore>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() => {
            if (Number(f.ral) > 0 && Number(f.netto) > 0 && Number(f.netto) <= cents(lordoMese))
              onGenera({
                ...f,
                ral: Number(f.ral),
                mensilita: Number(f.mensilita),
                netto: Number(f.netto),
              });
          }}
        >
          Compila il {anno}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
