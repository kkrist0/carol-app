import { useState, useCallback, useMemo } from "react";
import { getCategoryGroups, todayISO } from "../../utils/helpers";
import { Input, Label, Select } from "../ui/Forms";
import { Segmented } from "../ui/Segmented";
import Modal from "../ui/Modal";
import { BtnGhost, BtnPrimary, BtnDanger } from "../ui/Buttons";
import { metodiEntrata, metodiSpesa } from "../../config/constants";
import { CompanyAutocomplete } from "./CompanyAutocomplete";
import { ContaSubito } from "./ContaSubito";
import { keptContaDal } from "../../utils/finance";
import { hasLogoDevKey } from "../../utils/logoDev";

export function TxModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <TxForm key={props.tx?.id || "new"} {...props} /> : null;
}

function TxForm({ open, tx, onClose, onSave, data, onDelete }) {
  const isEdit = !!tx?.id;

  const getTransferNote = useCallback((contoId, contoDestId) => {
    const nomeOrigine = data.accounts.find((a) => a.id === contoId)?.nome || "";
    const nomeDestinazione = data.accounts.find((a) => a.id === contoDestId)?.nome || "";
    return `Trasferimento: ${nomeOrigine} ➔ ${nomeDestinazione}`;
  }, [data.accounts]);

  const existingCompanies = useMemo(() => {
    return [...new Set((data?.transactions || []).map((t) => t.compagnia).filter(Boolean))];
  }, [data.transactions]);
  const [form, setForm] = useState(() => {
    const initialTipo = tx?.tipo || "spesa";
    const initialConto = tx?.conto || data.accounts[0]?.id || "";
    const initialContoDest = tx?.contoDest || data.accounts[1]?.id || "";

    let initialNote = tx?.note || "";
    if (!tx?.id && initialTipo === "trasferimento") {
      initialNote = getTransferNote(initialConto, initialContoDest);
    }

    let defaultMetodo = initialTipo === "entrata" ? metodiEntrata[0] : metodiSpesa[0];
    if (initialTipo === "trasferimento") defaultMetodo = "Trasferimento";

    return { 
      tipo: initialTipo, 
      importo: tx?.importo || "", 
      data: tx?.data || todayISO(),
      categoria: tx?.categoria || "", 
      gruppo: tx?.gruppo || "", 
      sottocategoria: tx?.sottocategoria || "", 
      compagnia: tx?.compagnia || "",
      conto: initialConto, 
      contoDest: initialContoDest, 
      metodo: tx?.metodo || defaultMetodo, 
      note: initialNote, 
      tags: (tx?.tags || []).join(", "), 
      id: tx?.id,
      tripId: tx?.tripId,
      ricevuta: tx?.ricevuta,
      contaDal: tx?.contaDal,
    };
  });
  
  const isTr = form.tipo === "trasferimento";
  const selCat = data.categories.find((c) => c.id === form.categoria);
  const catGroups = getCategoryGroups(selCat);
  const spendGroups = catGroups.filter((g) => g !== "Entrate");
  const showGroupSelect = !isTr && form.tipo !== "entrata" && spendGroups.length > 1;
  const hasLogoDev = hasLogoDevKey();
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  let metodiAttuali = form.tipo === "entrata" ? [...metodiEntrata] : [...metodiSpesa];
  
  if (form.metodo && form.metodo !== "Trasferimento" && !metodiAttuali.includes(form.metodo)) {
    metodiAttuali.push(form.metodo);
  }

  // un conto eliminato resta scritto nel movimento: va detto, non sostituito in silenzio dal primo dell'elenco
  const contoMancante = (id) => (
    id && !data.accounts.some((a) => a.id === id) ? <option value={id}>Conto eliminato</option> : null
  );

  const submit = () => {
    const importo = Number(form.importo);
    if (!(importo > 0)) return;
    if (isTr) {
      if (!form.conto || !form.contoDest || form.conto === form.contoDest) return;
      onSave({ id: form.id, tipo: "trasferimento", importo, data: form.data, conto: form.conto, contoDest: form.contoDest, categoria: null, sottocategoria: "", metodo: "Trasferimento", note: form.note, tags: [], contaDal: keptContaDal(form) });
    } else {
      if (!form.categoria) return;
      const gruppo = form.gruppo || (spendGroups[0] || (form.tipo === "entrata" ? "Entrate" : "Wants"));
      onSave({
        ...form,
        contoDest: undefined,
        tripId: form.tipo === "spesa" ? form.tripId : undefined,
        ricevuta: form.tipo === "spesa" ? form.ricevuta : undefined,
        importo,
        gruppo,
        compagnia: form.compagnia?.trim() || undefined,
        contaDal: keptContaDal(form),
        tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean),
      });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? "Modifica movimento" : "Nuovo movimento"}>
      <Segmented
        block
        className="mb-4"
        label="Tipo di movimento"
        value={form.tipo}
        options={[{ value: "spesa", label: "Spesa" }, { value: "entrata", label: "Entrata" }, { value: "trasferimento", label: "Trasferimento" }]}
        onChange={(tipo) => {
        const newMetodi = tipo === "entrata" ? metodiEntrata : metodiSpesa;
        setForm((f) => {
          let newNote = f.note;
          if (tipo === "trasferimento") {
            if (!newNote || newNote.startsWith("Trasferimento:")) {
              newNote = getTransferNote(f.conto, f.contoDest);
            }
          } else if (f.tipo === "trasferimento" && newNote.startsWith("Trasferimento:")) {
            newNote = ""; 
          }

          return { 
            ...f, 
            tipo,
            categoria: tipo === f.tipo ? f.categoria : "", 
            sottocategoria: "",
            metodo: tipo === "trasferimento" ? "Trasferimento" : (newMetodi.includes(f.metodo) ? f.metodo : newMetodi[0]),
            note: newNote
          };
        });
        }}
      />
      {isTr && <p className="text-sm text-muted mb-3 -mt-1">Sposta denaro tra i tuoi conti: non conta come spesa né come entrata, e il patrimonio totale resta invariato.</p>}
      <div className="space-y-3">
        {/* DESCRIZIONE */}
        <div>
          <Label>Descrizione</Label>
          <Input placeholder="Descrizione spesa…" value={form.note} onChange={(e) => set("note", e.target.value)} />
        </div>
        
        {/* IMPORTO E DATA */}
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
              value={form.importo} 
              onChange={(e) => set("importo", e.target.value)}
              style={{ width: "100%", minWidth: 0 }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <Label>Data</Label>
            <Input 
              type="date" 
              required
              value={form.data} 
              onChange={(e) => set("data", e.target.value)} 
              style={{ width: "100%", minWidth: 0, paddingLeft: "8px", paddingRight: "8px" }} 
            />
          </div>
        </div>

        <ContaSubito data={form.data} value={form.contaDal} onChange={(v) => set("contaDal", v)} />

        {isTr ? (
          <>
            {/* TRASFERIMENTI: CONTI */}
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label>Dal conto</Label>
                <Select 
                  required
                  value={form.conto} 
                  onChange={(e) => {
                    const nuovoConto = e.target.value;
                    setForm((f) => {
                      let nuovoContoDest = f.contoDest;
                      
                      if (nuovoConto === f.contoDest) {
                        nuovoContoDest = data.accounts.find((a) => a.id !== nuovoConto)?.id || "";
                      }
                      
                      return { 
                        ...f, 
                        conto: nuovoConto, 
                        contoDest: nuovoContoDest,
                        note: getTransferNote(nuovoConto, nuovoContoDest) 
                      };
                    });
                  }}
                >
                  {contoMancante(form.conto)}
                  {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </Select>
              </div>
              <div className="min-w-0">
                <Label>Al conto</Label>
                <Select 
                  required
                  data-modal-invalid={String(form.conto === form.contoDest)}
                  data-modal-message="Scegli conti diversi per origine e destinazione."
                  value={form.contoDest} 
                  onChange={(e) => {
                    const nuovoContoDest = e.target.value;
                    setForm((f) => ({ ...f, contoDest: nuovoContoDest, note: getTransferNote(f.conto, nuovoContoDest) }));
                  }}
                >
                  {contoMancante(form.contoDest)}
                  {data.accounts.filter((a) => a.id !== form.conto).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </Select>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* CONTO E METODO AFFIANCATI */}
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0"><Label>Conto</Label><Select required value={form.conto} onChange={(e) => set("conto", e.target.value)}>{contoMancante(form.conto)}{data.accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
              <div className="min-w-0">
                <Label>Metodo</Label>
                <Select value={form.metodo} onChange={(e) => set("metodo", e.target.value)}>
                  {metodiAttuali.map((m) => <option key={m}>{m}</option>)}
                </Select>
              </div>
            </div>
            
            {/* CATEGORIA */}
            <div>
              <Label>Categoria</Label>
              <Select 
                required
                data-modal-invalid={String(!isTr && !form.categoria)}
                value={form.categoria} 
                onChange={(e) => {
                  const id = e.target.value;
                  const cat = data.categories.find((c) => c.id === id);
                  const groups = cat ? getCategoryGroups(cat) : [];
                  setForm((f) => ({ 
                    ...f, 
                    categoria: id, 
                    sottocategoria: "", 
                    gruppo: groups.includes(f.gruppo) ? f.gruppo : groups[0] || "" 
                  }));
                }}
              >
                <option value="">Seleziona categoria...</option>
                {form.categoria && !selCat && <option value={form.categoria}>Categoria eliminata</option>}
                {data.categories
                  .filter((c) => form.tipo === "entrata" ? getCategoryGroups(c).includes("Entrate") : !getCategoryGroups(c).includes("Entrate"))
                  .sort((a, b) => a.ordine - b.ordine)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.icona} {c.nome}</option>
                  ))
                }
              </Select>
            </div>

            {showGroupSelect && (
              <div>
                <Label>Gruppo di spesa</Label>
                <Select value={form.gruppo || spendGroups[0]} onChange={(e) => set("gruppo", e.target.value)}>
                  {spendGroups.map((g) => <option key={g} value={g}>{g}</option>)}
                </Select>
              </div>
            )}
            
            {selCat?.sottocategorie?.length > 0 && (
              <div>
                <Label>Sottocategoria</Label>
                <Select value={form.sottocategoria} onChange={(e) => set("sottocategoria", e.target.value)}>
                  <option value="">Nessuna</option>
                  {selCat.sottocategorie.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </div>
            )}

            {hasLogoDev && (
              <div className="min-w-0">
                <CompanyAutocomplete 
                  value={form.compagnia} 
                  onChange={(val) => set("compagnia", val)} 
                  existingCompanies={existingCompanies} 
                  categoryIcon={selCat?.icona || "•"}
                />
              </div>
            )}

            <div className="min-w-0">
              <Label>Tag</Label>
              <Input placeholder="es. vacanza..." value={form.tags} onChange={(e) => set("tags", e.target.value)} />
            </div>
          </>
        )}
      </div>
      {/* SEZIONE PULSANTI */}
      <div className="modal-actions flex flex-row justify-between items-center mt-6 w-full gap-2">
        <div className="shrink-0">
          {/* Mostra Elimina solo se stiamo modificando un movimento esistente */}
          {isEdit && (
            <BtnDanger
              type="button"
              onClick={() => {
                onDelete(tx.id, () => onClose()); 
              }}
            >
              Elimina
            </BtnDanger>
          )}
        </div>
        <div className="flex flex-row items-center gap-2 sm:gap-3 shrink-0">
          <BtnGhost onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary onClick={submit}>{isEdit ? "Salva" : isTr ? "Trasferisci" : "Aggiungi"}</BtnPrimary>
        </div>
      </div>
    </Modal>
  );
}
