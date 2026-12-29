import { useState } from "react";
import { eur, todayISO, uid } from "../../utils/helpers";
import { positionOf } from "../../utils/finance";
import { Segmented } from "../../components/ui/Segmented";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";

export function TradeModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <TradeForm key={props.trade?.id || "new"} {...props} /> : null;
}

function TradeForm({ open, trade, assets, data, onClose, onSave }) {
  const [f, setF] = useState(() => {
    const t = trade || {};
    const linked = data?.transactions?.find((x) => x.id === t.linkedTxId);
    return {
      id: t.id,
      assetId: t.assetId || assets?.[0]?.id || "",
      data: t.data || todayISO(),
      tipo: t.tipo || "acquisto",
      quantita: t.quantita ?? "",
      prezzo: t.prezzo ?? "",
      commissioni: t.commissioni ?? "",
      conto: linked?.conto || data?.accounts?.[0]?.id || "",
      note: t.note || ""
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  
  const isBuy = f.tipo === "acquisto";
  const possedute = positionOf((data?.trades || []).filter((t) => t.assetId === f.assetId && t.id !== f.id)).qta;
  const troppe = f.tipo === "vendita" && Number(f.quantita) > possedute + 1e-9;
  const totale = isBuy
    ? (Number(f.quantita) || 0) * (Number(f.prezzo) || 0) + (Number(f.commissioni) || 0)
    : (Number(f.quantita) || 0) * (Number(f.prezzo) || 0) - (Number(f.commissioni) || 0);

  const accsList = data?.accounts || [];
  const assetsList = assets || [];

  return (
    <Modal open={open} onClose={onClose} title={f.id ? "Modifica operazione" : "Nuova operazione"}>
      <div className="space-y-4">
        <Segmented block label="Tipo di operazione" value={f.tipo} onChange={(tipo) => set("tipo", tipo)} options={[{ value: "acquisto", label: "Acquisto" }, { value: "vendita", label: "Vendita" }, { value: "dividendo", label: "Dividendo" }]} />
        <div><Label>Strumento</Label><Select required value={f.assetId} onChange={(e) => set("assetId", e.target.value)}><option value="">Seleziona uno strumento...</option>{assetsList.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>{f.tipo === "dividendo" ? "Quote possedute" : "Quantità"}</Label><Input required type="number" min="0.0001" step="0.0001" data-modal-invalid={String(troppe)} data-modal-message={`Ne possiedi ${+possedute.toFixed(4)}: non puoi venderne di più.`} value={f.quantita} onChange={(e) => set("quantita", e.target.value)} placeholder="10" /></div>
          <div><Label>{f.tipo === "dividendo" ? "Dividendo per quota" : "Prezzo unitario"}</Label><Input required type="number" min="0" step="0.0001" value={f.prezzo} onChange={(e) => set("prezzo", e.target.value)} placeholder="98,50" /></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Data</Label><Input required type="date" value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
          <div><Label>Conto</Label><Select value={f.conto} onChange={(e) => set("conto", e.target.value)}>{accsList.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Commissioni</Label><Input type="number" step="0.01" value={f.commissioni} onChange={(e) => set("commissioni", e.target.value)} placeholder="2,95" /></div>
          <div className="flex items-end"><p className="text-xs text-muted">Il conto selezionato verrà usato per registrare automaticamente il movimento di spesa.</p></div>
        </div>
        {totale > 0 && <p className="text-xs text-muted">Totale operazione: <b className="text-ink">{typeof eur !== "undefined" ? eur(totale) : totale}</b></p>}
        <div><Label>Note</Label><Input value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="PAC mensile…" /></div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { const q = Number(f.quantita), p = Number(f.prezzo); if (!(q > 0) || !(p >= 0) || !f.assetId || troppe) return; onSave({ ...f, id: f.id || uid(), quantita: q, prezzo: p, commissioni: Number(f.commissioni) || 0 }); }}>{f.id ? "Salva operazione" : "Registra operazione"}</BtnPrimary>
      </div>
    </Modal>
  );
}
