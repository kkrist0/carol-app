import { useState } from "react";
import { eur, todayISO, uid } from "../../utils/helpers";
import { BtnPrimary, BtnGhost, BtnDanger } from "../../components/ui/Buttons";
import { Input, Interruttore, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { quotaTfrAnnua } from "../../utils/tfr";

export function JobModal({ job, jobs, onClose, onSave, onDelete }) {
  const [f, setF] = useState(() => ({
    id: job.id,
    azienda: job.azienda || "",
    ruolo: job.ruolo || "",
    ccnl: job.ccnl || "",
    livello: job.livello || "",
    assunzione: job.assunzione || todayISO(),
    fine: job.fine || "",
    ral: job.ral ?? "",
    mensilita: job.mensilita ?? 13,
    netto: job.netto ?? "",
    lordo: job.lordo ?? "",
    fondo: Boolean(job.fondoDal),
    fondoDal: job.fondoDal || "",
    fondoMio: job.fondoMio || "",
    fondoAzienda: job.fondoAzienda || "",
    buonoPasto: job.buonoPasto || "",
    benefitNome: job.benefitNome || "",
    benefitAnnuo: job.benefitAnnuo || "",
    benefitAnni: job.benefitAnni || {},
    note: job.note || "",
  }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const ralNum = Number(f.ral) || 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={f.id ? "Modifica contratto" : "Nuovo contratto"}
      wide
    >
      <div className="space-y-4">
        {!f.id && jobs.length > 0 && (
          <p className="text-sm text-muted">Resti nella stessa azienda e il TFR non ti è stato pagato? Modifica il contratto che hai già: con uno nuovo il TFR conterebbe due volte.</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Azienda</Label>
            <Input
              required
              data-modal-invalid={String(!f.azienda.trim())}
              value={f.azienda}
              onChange={(e) => set("azienda", e.target.value)}
              placeholder="es. Reply"
            />
          </div>
          <div>
            <Label>Ruolo</Label>
            <Input
              required
              data-modal-invalid={String(!f.ruolo.trim())}
              value={f.ruolo}
              onChange={(e) => set("ruolo", e.target.value)}
              placeholder="es. Full Stack Developer"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>CCNL</Label>
            <Input
              value={f.ccnl}
              onChange={(e) => set("ccnl", e.target.value)}
              placeholder="es. Metalmeccanico"
            />
          </div>
          <div>
            <Label>Livello</Label>
            <Input
              value={f.livello}
              onChange={(e) => set("livello", e.target.value)}
              placeholder="es. D2"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Assunzione</Label>
            <Input
              type="date"
              value={f.assunzione}
              onChange={(e) => set("assunzione", e.target.value)}
            />
          </div>
          <div>
            <Label>Fine (se conclusa)</Label>
            <Input
              type="date"
              value={f.fine}
              min={f.assunzione || undefined}
              data-modal-message="La fine non può venire prima dell'assunzione."
              onChange={(e) => set("fine", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <Label>RAL €</Label>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={f.ral}
              onChange={(e) => set("ral", e.target.value)}
              placeholder="30000"
            />
          </div>
          <div>
            <Label>Mensilità</Label>
            <Select
              value={f.mensilita}
              onChange={(e) => set("mensilita", Number(e.target.value))}
            >
              {[12, 13, 14, 15, 16].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Netto mensile €</Label>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={f.netto}
              onChange={(e) => set("netto", e.target.value)}
              placeholder="1650"
            />
          </div>
          <div>
            <Label>Lordo mensile €</Label>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={f.lordo}
              onChange={(e) => set("lordo", e.target.value)}
              placeholder="2300"
            />
          </div>
        </div>
        {ralNum > 0 && (
          <p className="text-xs text-muted">
            Accantonamento TFR stimato:{" "}
            <b className="text-up">{eur(quotaTfrAnnua(ralNum))}</b>{" "}
            l'anno, circa {eur(quotaTfrAnnua(ralNum) / 12)} al mese.
          </p>
        )}
        <Interruttore checked={f.fondo} onChange={(v) => setF((x) => ({ ...x, fondo: v, fondoDal: x.fondoDal || x.assunzione }))}>
          Il TFR va a un fondo pensione
        </Interruttore>
        {f.fondo && (
          <div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label>Dal</Label>
                <Input type="date" required value={f.fondoDal} onChange={(e) => set("fondoDal", e.target.value)} />
              </div>
              {[["fondoMio", "Contributo mio %"], ["fondoAzienda", "Contributo azienda %"]].map(([k, label]) => (
                <div key={k}>
                  <Label>{label}</Label>
                  <Input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="0" value={f[k]} onChange={(e) => set(k, e.target.value)} />
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Il TFR maturato prima di quella data resta in azienda. Le percentuali si calcolano sul lordo; in ogni busta puoi correggere la cifra.</p>
          </div>
        )}
        <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3">
          <div>
            <Label>Buono pasto €</Label>
            <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="es. 8" value={f.buonoPasto} onChange={(e) => set("buonoPasto", e.target.value)} />
          </div>
          <div>
            <Label>Benefit annuo €</Label>
            <Input type="number" inputMode="decimal" min="0" step="0.01" placeholder="es. 250" value={f.benefitAnnuo} onChange={(e) => set("benefitAnnuo", e.target.value)} />
          </div>
          <div className="max-sm:col-span-2">
            <Label>Nome del benefit</Label>
            <Input placeholder="es. Buoni acquisto" value={f.benefitNome} onChange={(e) => set("benefitNome", e.target.value)} />
          </div>
        </div>
        <div>
          <Label>Note</Label>
          <Input
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="es. smart working, orario"
          />
        </div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        {f.id && <BtnDanger onClick={() => onDelete(job)} className="mr-auto">Elimina</BtnDanger>}
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() => {
            if (!f.azienda.trim() || !f.ruolo.trim()) return;
            const { fondo, ...campi } = f;
            onSave({
              ...campi,
              id: f.id || uid(),
              azienda: f.azienda.trim(),
              ruolo: f.ruolo.trim(),
              ral: Number(f.ral) || 0,
              netto: Number(f.netto) || 0,
              lordo: Number(f.lordo) || 0,
              fondoDal: fondo ? f.fondoDal : "",
              fondoMio: fondo ? Number(f.fondoMio) || 0 : 0,
              fondoAzienda: fondo ? Number(f.fondoAzienda) || 0 : 0,
              buonoPasto: Number(f.buonoPasto) || 0,
              benefitNome: f.benefitNome.trim(),
              benefitAnnuo: Number(f.benefitAnnuo) || 0,
            });
          }}
        >
          {f.id ? "Salva contratto" : "Aggiungi contratto"}
        </BtnPrimary>
      </div>
    </Modal>
  );
};
