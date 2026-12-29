import { useState, useEffect } from "react";
import { eur, todayISO, uid } from "../../utils/helpers";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { quotaTfrAnnua } from "../../hooks/useCarriera";

export function JobModal({ open, job, onClose, onSave }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const timer = setTimeout(() => {
    const j = job || {};
    setF({
      id: j.id,
      azienda: j.azienda || "",
      ruolo: j.ruolo || "",
      ccnl: j.ccnl || "",
      livello: j.livello || "",
      assunzione: j.assunzione || todayISO(),
      fine: j.fine || "",
      ral: j.ral ?? "",
      mensilita: j.mensilita ?? 13,
      netto: j.netto ?? "",
      lordo: j.lordo ?? "",
      tfrInAzienda: j.tfrInAzienda !== false,
      note: j.note || "",
    });
  }, 0);
  return () => clearTimeout(timer);
}, [open, job]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const ralNum = Number(f.ral) || 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={f.id ? "Modifica contratto" : "Nuovo contratto"}
      wide
    >
      <div className="space-y-4">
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
              onChange={(e) => set("fine", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <Label>RAL €</Label>
            <Input
              type="number"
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
              value={f.netto}
              onChange={(e) => set("netto", e.target.value)}
              placeholder="1650"
            />
          </div>
          <div>
            <Label>Lordo mensile €</Label>
            <Input
              type="number"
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
        <button
          onClick={() => set("tfrInAzienda", !f.tfrInAzienda)}
          className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all ${
            f.tfrInAzienda
              ? "bg-accent-soft border-accent"
              : "bg-raised border-line"
          }`}
        >
          <span
            className={`w-10 rounded-full transition-all relative shrink-0 ${
              f.tfrInAzienda
                ? "bg-accent"
                : "bg-field-muted"
            }`}
            style={{ height: 22 }}
          >
            <span
              className={`absolute top-1 w-4.5 h-4.5 rounded-full bg-white transition-all ${
                f.tfrInAzienda ? "left-5.5" : "left-1"
              }`}
            />
          </span>
          <span className="text-sm text-ink text-left">
            TFR lasciato in azienda (se destinato a un fondo pensione,
            disattiva)
          </span>
        </button>
        <div>
          <Label>Note</Label>
          <Input
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="benefit, welfare, smart working…"
          />
        </div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() => {
            if (!f.azienda.trim() || !f.ruolo.trim()) return;
            onSave({
              ...f,
              id: f.id || uid(),
              azienda: f.azienda.trim(),
              ruolo: f.ruolo.trim(),
              ral: Number(f.ral) || 0,
              netto: Number(f.netto) || 0,
              lordo: Number(f.lordo) || 0,
            });
          }}
        >
          {f.id ? "Salva contratto" : "Aggiungi contratto"}
        </BtnPrimary>
      </div>
    </Modal>
  );
};
