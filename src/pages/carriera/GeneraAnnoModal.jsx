import { useState, useEffect } from "react";
import { eur } from "../../utils/helpers";
import { cents } from "../../utils/finance";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";

export function GeneraAnnoModal({ open, anno, jobs, jobAttivo, onClose, onGenera }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const handle = requestAnimationFrame(() => {
    const j = jobAttivo || jobs[0];
    setF({
      jobId: j?.id || "",
      ral: j?.ral || "",
      mensilita: j?.mensilita || 14,
      netto: j?.netto || "",
      sovrascrivi: false,
    });
  });
  return () => cancelAnimationFrame(handle);
}, [open, jobAttivo, jobs]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const lordoMese = (Number(f.ral) || 0) / (Number(f.mensilita) || 1);
  return (
    <Modal open={open} onClose={onClose} title={`Genera i mesi del ${anno}`}>
      <p className="text-xs text-muted mb-4">
        Crea in un colpo solo le buste paga dell'anno. Restano tutte modificabili:
        quelle che hai già inserito a mano non vengono toccate.
      </p>
      <div className="space-y-3">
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
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>RAL</Label>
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
          <Label>Netto medio mensile</Label>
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
        <div className="rounded-[10px] bg-raised border border-line p-3 text-xs text-muted space-y-1">
          <div className="flex justify-between">
            <span>Lordo per mensilità</span>
            <b className="text-ink tabular-nums">{eur(lordoMese)}</b>
          </div>
          {Number(f.mensilita) >= 13 && (
            <div className="flex justify-between">
              <span>Tredicesima a dicembre</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
          {Number(f.mensilita) >= 14 && (
            <div className="flex justify-between">
              <span>Quattordicesima a giugno</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
        </div>
        <button
          onClick={() => set("sovrascrivi", !f.sovrascrivi)}
          className={`w-full flex items-center gap-3 p-3 rounded-[10px] border transition-all ${
            f.sovrascrivi
              ? "bg-down/10 border-down/40"
              : "bg-raised border-line"
          }`}
        >
          <span
            className={`w-10 rounded-full transition-all relative shrink-0 ${
              f.sovrascrivi ? "bg-down" : "bg-field-muted"
            }`}
            style={{ height: 22 }}
          >
            <span
              className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white transition-all ${
                f.sovrascrivi ? "left-5.5" : "left-0.5"
              }`}
            />
          </span>
          <span className="text-xs text-ink text-left">
            Sovrascrivi anche i mesi che ho modificato a mano
          </span>
        </button>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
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
          Genera {anno}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
