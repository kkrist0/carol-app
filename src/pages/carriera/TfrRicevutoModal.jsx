import { useState } from "react";
import { eur, todayISO } from "../../utils/helpers";
import { BtnDanger, BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { Segmented } from "../../components/ui/Segmented";

/** Il TFR pagato da un'azienda: il saldo finale chiude il conto, un anticipo lo riduce. */
export function TfrRicevutoModal({ azienda, voce, onClose, onSave, onDelete }) {
  const { job, totale } = azienda;
  const [f, setF] = useState(() => ({
    tipo: voce?.tipo || (azienda.stato === "corso" ? "anticipo" : "liquidazione"),
    data: voce?.data || todayISO(),
    lordo: voce?.lordo ?? (azienda.stato === "corso" ? "" : totale || ""),
    netto: voce?.netto ?? "",
    note: voce?.note || "",
  }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const saldo = f.tipo === "liquidazione";
  const campo = (k, label, props) => (
    <div><Label>{label}</Label><Input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} /></div>
  );
  return (
    <Modal open onClose={onClose} title={`TFR ricevuto${job ? ` da ${job.azienda}` : ""}`}>
      <div className="space-y-4">
        <Segmented
          block
          label="Che cosa hai ricevuto"
          value={f.tipo}
          // il totale si propone solo per il saldo: di un anticipo non si sa quanto sia
          onChange={(tipo) => setF((x) => ({ ...x, tipo, lordo: voce ? x.lordo : tipo === "liquidazione" ? x.lordo || totale || "" : x.lordo === totale ? "" : x.lordo }))}
          options={[{ value: "liquidazione", label: "Saldo finale" }, { value: "anticipo", label: "Anticipo" }]}
        />
        <p className="text-sm text-muted">
          {saldo ? `Chiude il TFR di questa azienda. ${voce || !totale ? "" : `L'app ne stima ${eur(totale)}: correggi il lordo con la cifra del cedolino.`}` : "Si toglie dal TFR rimasto in azienda."}
        </p>
        {saldo && job && !job.fine && (
          <p className="text-sm text-warn">Il contratto non ha una data di fine: dopo il saldo i suoi mesi non contano più nel TFR.</p>
        )}
        <div><Label>Data</Label><Input type="date" required max={todayISO()} value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-4">
          {campo("lordo", "Lordo €", { required: true })}
          {campo("netto", "Netto ricevuto €", { max: f.lordo || undefined, "data-modal-message": "Il netto non può superare il lordo." })}
        </div>
        <div><Label>Note</Label><Input value={f.note} onChange={(e) => set("note", e.target.value)} placeholder={saldo ? undefined : "es. acquisto prima casa"} /></div>
      </div>
      <div className="modal-actions mt-6 flex justify-end gap-3">
        {voce && <BtnDanger onClick={onDelete} className="mr-auto">Elimina</BtnDanger>}
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => onSave({ ...f, lordo: Number(f.lordo), netto: f.netto === "" ? null : Number(f.netto), note: f.note.trim() })}>Salva</BtnPrimary>
      </div>
    </Modal>
  );
}
