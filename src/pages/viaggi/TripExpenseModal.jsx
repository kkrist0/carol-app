import { useState } from "react";
import { todayISO, tripStatus } from "../../utils/helpers";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { ContaSubito } from "../../components/shared/ContaSubito";
import { metodiSpesa } from "../../config/constants";
import Modal from "../../components/ui/Modal";
import { Input, Label, Select } from "../../components/ui/Forms";

export function TripExpenseModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <TripExpenseForm key={props.exp?.id || "new"} {...props} /> : null;
}

function TripExpenseForm({ open, exp, trip, accounts, categories, onClose, onSave, onDelete }) {
  const travelCategory = categories.find((category) => category.nome.trim().toLowerCase() === "viaggi");
  const subcategories = travelCategory?.sottocategorie || [];
  const [f, setF] = useState(() => {
    return { 
      id: exp?.id, 
      data: exp?.data || (tripStatus(trip) === "futuro" ? trip.partenza : todayISO()),
      sottocategoria: exp?.sottocategoria || "",
      importo: exp?.importo ?? "", 
      descrizione: exp?.note?.replace(`${trip.nome}: `, "") || "",
      metodo: exp?.metodo || metodiSpesa[0],
      conto: exp?.conto || accounts[0]?.id || "", 
      ricevuta: exp?.ricevuta || "",
      contaDal: exp?.contaDal 
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  let metodiAttuali = [...metodiSpesa];
  if (f.metodo && !metodiAttuali.includes(f.metodo)) {
    metodiAttuali.push(f.metodo);
  }

  return (
    <Modal open={open} onClose={onClose} title={exp?.id ? "Modifica spesa" : "Nuova spesa di viaggio"}>
      <div className="space-y-4">
        
        {/* DESCRIZIONE (In cima, come nel TxModal) */}
        <div>
          <Label>Descrizione</Label>
          <Input placeholder="es. Cena al ristorante sul porto" value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} />
        </div>

        {/* IMPORTO E DATA AFFIANCATI */}
        <div className="flex w-full gap-3">
          <div className="flex-1 min-w-0">
            <Label>Importo</Label>
            <Input 
              type="number" 
              inputMode="decimal" 
              step="0.01" 
              min="0.01"
              required
              placeholder="0,00" 
              value={f.importo} 
              onChange={(e) => set("importo", e.target.value)} 
              style={{ width: "100%", minWidth: 0 }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <Label>Data</Label>
            <Input 
              type="date" 
              required
              value={f.data} 
              onChange={(e) => set("data", e.target.value)} 
              style={{ width: "100%", minWidth: 0, paddingLeft: "8px", paddingRight: "8px" }}
            />
          </div>
        </div>

        <ContaSubito data={f.data} value={f.contaDal} onChange={(v) => set("contaDal", v)} />

        {/* CONTO E METODO AFFIANCATI */}
        <div className="grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <Label>Conto</Label>
            <Select required value={f.conto} onChange={(e) => set("conto", e.target.value)}>
              {f.conto && !accounts.some((a) => a.id === f.conto) && <option value={f.conto}>Conto eliminato</option>}
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </Select>
          </div>
          <div className="min-w-0">
            <Label>Metodo</Label>
            <Select value={f.metodo} onChange={(e) => set("metodo", e.target.value)}>
              {metodiAttuali.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </div>
        </div>

        {/* SOTTOCATEGORIA */}
        <div>
          <Label>Sottocategoria di Viaggi</Label>
          <Select value={f.sottocategoria} onChange={(e) => set("sottocategoria", e.target.value)}>
            <option value="">Nessuna sottocategoria</option>
            {subcategories.map((subcategory) => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
          </Select>
          {!travelCategory && <p className="text-xs text-muted mt-1">La categoria Viaggi verrà creata senza sottocategorie.</p>}
        </div>

        {/* LINK RICEVUTA */}
        <div>
          <Label>Link ricevuta</Label>
          <Input placeholder="https://… (facoltativo)" value={f.ricevuta} onChange={(e) => set("ricevuta", e.target.value)} />
        </div>

        <p className="text-xs text-muted">Questa spesa verrà registrata nel bilancio.</p>
      </div>

      {/* SEZIONE PULSANTI BLINDATA PER MOBILE */}
      <div className="modal-actions flex flex-row justify-between items-center mt-6 w-full gap-2">
        <div className="shrink-0">
          {/* Se un domani vorrai passare l'onDelete anche qui, lo spazio è già predisposto! */}
          {exp?.id && onDelete && (
            <button 
              onClick={() => { onDelete(exp.id, () => onClose()); }} 
              className="min-h-11 px-1 text-sm text-down hover:underline"
            >
              Elimina
            </button>
          )}
        </div>
        
        <div className="flex flex-row items-center gap-2 sm:gap-3 shrink-0">
          <BtnGhost onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary onClick={() => { const v = Number(f.importo); if (v > 0) onSave({ ...f, importo: v }); }}>
            {exp?.id ? "Salva spesa" : "Aggiungi spesa"}
          </BtnPrimary>
        </div>
      </div>
    </Modal>
  );
};
