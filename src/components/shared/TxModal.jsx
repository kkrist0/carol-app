import { useState, useCallback, useMemo } from "react";
import { UsersRound } from "lucide-react";
import { getCategoryGroups, todayISO } from "../../utils/helpers";
import { Input, Label, Select } from "../ui/Forms";
import { Segmented } from "../ui/Segmented";
import Modal from "../ui/Modal";
import { BtnGhost, BtnPrimary, BtnDanger } from "../ui/Buttons";
import { metodiEntrata, metodiSpesa } from "../../config/constants";
import { PrimiPassi } from "./PrimiPassi";
import { DescrizioneConLogo } from "./DescrizioneConLogo";
import { ContaSubito } from "./ContaSubito";
import { activeAccounts, keptContaDal, suggestTx } from "../../utils/finance";

export function TxModal(props) {
  const { open, tx, data, update, onClose } = props;
  if (!open) return null;
  // senza conti o categorie il modulo non si può compilare: si creano qui e poi compare
  if (!tx?.id && (!data.accounts.length || (!data.categories.length && tx?.tipo !== "trasferimento"))) {
    return <Modal open onClose={onClose} title="Prima di iniziare" giaSalvato><PrimiPassi data={data} update={update} /></Modal>;
  }
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return <TxForm key={tx?.id || "new"} {...props} />;
}

function TxForm({ open, tx, onClose, onSave, data, onDelete, onDuplicate }) {
  const isEdit = !!tx?.id;
  const conti = (keep) => activeAccounts(data.accounts, keep);
  // una copia non va su un conto archiviato
  const aperto = (id) => (conti().some((a) => a.id === id) ? id : undefined);

  const getTransferNote = useCallback((contoId, contoDestId) => {
    const nomeOrigine = data.accounts.find((a) => a.id === contoId)?.nome || "";
    const nomeDestinazione = data.accounts.find((a) => a.id === contoDestId)?.nome || "";
    return `Trasferimento: ${nomeOrigine} ➔ ${nomeDestinazione}`;
  }, [data.accounts]);

  // il movimento che si modifica non fa da esempio a se stesso
  const history = useMemo(() => data.transactions.filter((t) => t.id !== tx?.id), [data.transactions, tx?.id]);
  // nei movimenti nuovi, i campi non ancora toccati seguono la descrizione e le abitudini
  const proponi = (f) => {
    if (isEdit || f.tipo === "trasferimento") return f;
    const s = suggestTx(history, activeAccounts(data.accounts), { tipo: f.tipo, note: f.note, conto: f.scelti.conto ? f.conto : undefined });
    const nota = data.categories.some((c) => c.id === s.categoria);
    return {
      ...f,
      conto: s.conto,
      metodo: f.scelti.metodo ? f.metodo : s.metodo,
      ...(f.scelti.categoria ? {} : {
        categoria: nota ? s.categoria : "",
        sottocategoria: nota ? s.sottocategoria : "",
        gruppo: nota ? s.gruppo : "",
      }),
    };
  };

  const [form, setForm] = useState(() => {
    const initialTipo = tx?.tipo || "spesa";
    const initialConto = tx?.conto || conti().find((a) => a.id !== tx?.contoDest)?.id || "";
    const initialContoDest = tx?.contoDest || conti().find((a) => a.id !== initialConto)?.id || "";

    let initialNote = tx?.note || "";
    if (!tx?.id && initialTipo === "trasferimento") {
      initialNote = getTransferNote(initialConto, initialContoDest);
    }

    let defaultMetodo = initialTipo === "entrata" ? metodiEntrata[0] : metodiSpesa[0];
    if (initialTipo === "trasferimento") defaultMetodo = "Trasferimento";

    return proponi({ 
      scelti: { conto: !!tx?.conto, categoria: !!tx?.categoria, metodo: !!tx?.metodo },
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
      creditoId: tx?.creditoId,
    });
  });
  
  const isTr = form.tipo === "trasferimento";
  // un rimborso non ha categoria: non è una dimenticanza
  const rimborso = form.tipo === "entrata" && (!!form.creditoId || form.tags.split(",").some((s) => s.trim() === "credito"));
  const elencoTag = form.tags.split(",").map((s) => s.trim()).filter(Boolean);
  const categorie = data.categories
    .filter((c) => getCategoryGroups(c).includes("Entrate") === (form.tipo === "entrata"))
    .sort((a, b) => a.ordine - b.ordine);
  // rimborsi e investimenti hanno un credito o un'operazione dietro
  const semplice = isEdit && !rimborso && !tx.creditoId && tx.metodo !== "Investimento";
  const selCat = data.categories.find((c) => c.id === form.categoria);
  const sottocategorie = selCat?.sottocategorie || [];
  const catGroups = getCategoryGroups(selCat);
  const spendGroups = catGroups.filter((g) => g !== "Entrate");
  const showGroupSelect = !isTr && form.tipo !== "entrata" && spendGroups.length > 1;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const scegli = (k, patch) => setForm((f) => proponi({ ...f, ...patch, scelti: { ...f.scelti, [k]: true } }));

  let metodiAttuali = form.tipo === "entrata" ? [...metodiEntrata] : [...metodiSpesa];
  
  if (form.metodo && form.metodo !== "Trasferimento" && !metodiAttuali.includes(form.metodo)) {
    metodiAttuali.push(form.metodo);
  }

  // un conto eliminato resta scritto nel movimento: va detto, non sostituito in silenzio dal primo dell'elenco
  const contoMancante = (id) => (
    id && !data.accounts.some((a) => a.id === id) ? <option value={id}>Conto eliminato</option> : null
  );

  const submit = (poi) => {
    const importo = Number(form.importo);
    if (!(importo > 0)) return;
    // il legame con un credito vale solo finché il movimento resta dello stesso tipo
    const creditoId = form.tipo === tx?.tipo ? form.creditoId : undefined;
    if (isTr) {
      if (!form.conto || !form.contoDest || form.conto === form.contoDest) return;
      onSave({ id: form.id, creditoId, tipo: "trasferimento", importo, data: form.data, conto: form.conto, contoDest: form.contoDest, categoria: null, sottocategoria: "", metodo: "Trasferimento", note: form.note, tags: [], contaDal: keptContaDal(form) }, poi);
    } else {
      if (!form.categoria && !rimborso) return;
      const gruppo = form.gruppo || (spendGroups[0] || (form.tipo === "entrata" ? "Entrate" : "Wants"));
      onSave({
        ...form,
        scelti: undefined,
        categoria: form.categoria || null,
        creditoId,
        contoDest: undefined,
        tripId: form.tipo === "spesa" ? form.tripId : undefined,
        ricevuta: form.tipo === "spesa" ? form.ricevuta : undefined,
        importo,
        gruppo,
        compagnia: form.compagnia?.trim() || undefined,
        contaDal: keptContaDal(form),
        tags: elencoTag,
      }, poi);
    }
  };

  return (
    <Modal open={open} onClose={onClose} focusOnMobile={!isEdit} title={isEdit ? "Modifica movimento" : "Nuovo movimento"}>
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

          return proponi({ 
            ...f, 
            scelti: tipo === f.tipo ? f.scelti : { ...f.scelti, categoria: false },
            tipo,
            categoria: tipo === f.tipo ? f.categoria : "", 
            sottocategoria: "",
            metodo: tipo === "trasferimento" ? "Trasferimento" : (newMetodi.includes(f.metodo) ? f.metodo : newMetodi[0]),
            note: newNote
          });
        });
        }}
      />
      {isTr && <p className="text-sm text-muted mb-4 -mt-1">Sposta denaro tra i tuoi conti: non conta come spesa né come entrata, e il patrimonio totale resta invariato.</p>}
      <div className="space-y-4">
        {/* IMPORTO E DATA */}
        <div className="flex w-full gap-3">
          <div className="flex-1 min-w-0">
            <Label>Importo €</Label>
            <Input 
              type="number" 
              inputMode="decimal" 
              step="0.01" 
              min="0.01"
              required
              data-autofocus={isEdit ? undefined : true}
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

        {/* DESCRIZIONE */}
        <DescrizioneConLogo
          label="Descrizione"
          placeholder={form.tipo === "entrata" ? "Descrizione entrata…" : "Descrizione spesa…"}
          value={form.note}
          onChange={(v) => setForm((f) => proponi({ ...f, note: v }))}
          compagnia={form.compagnia}
          onCompagnia={(v) => set("compagnia", v)}
          history={history}
          semplice={isTr}
        />
        
        <ContaSubito data={form.data} value={form.contaDal} onChange={(v) => set("contaDal", v)} />

        {isTr ? (
          <>
            {/* TRASFERIMENTI: CONTI */}
            <div className="grid grid-cols-2 gap-4">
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
                        nuovoContoDest = conti().find((a) => a.id !== nuovoConto)?.id || "";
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
                  {conti(form.conto).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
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
                  {conti(form.contoDest).filter((a) => a.id !== form.conto).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </Select>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div className="min-w-0"><Label>Conto</Label><Select required value={form.conto} onChange={(e) => scegli("conto", { conto: e.target.value })}>{contoMancante(form.conto)}{conti(form.conto).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
              <div className="min-w-0">
                <Label>Metodo</Label>
                <Select value={form.metodo} onChange={(e) => scegli("metodo", { metodo: e.target.value })}>
                  {metodiAttuali.map((m) => <option key={m}>{m}</option>)}
                </Select>
              </div>
              {/* CATEGORIA */}
              <div className="min-w-0">
                <Label>Categoria</Label>
                <Select 
                  required={!rimborso}
                  data-modal-invalid={String(!isTr && !rimborso && !form.categoria)}
                  data-modal-message={categorie.length ? undefined : `Non hai categorie di ${form.tipo}: creane una nella pagina Categorie.`}
                  value={form.categoria} 
                  onChange={(e) => {
                    const id = e.target.value;
                    const cat = data.categories.find((c) => c.id === id);
                    const groups = cat ? getCategoryGroups(cat) : [];
                    scegli("categoria", { categoria: id, sottocategoria: "", gruppo: groups.includes(form.gruppo) ? form.gruppo : groups[0] || "" });
                  }}
                >
                  <option value="">{rimborso ? "Nessuna (rimborso)" : "Seleziona…"}</option>
                  {form.categoria && !selCat && <option value={form.categoria}>Categoria eliminata</option>}
                  {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Select>
              </div>
              {/* sempre al suo posto: spenta se la categoria non ne ha */}
              <div className="min-w-0">
                <Label>Sottocategoria</Label>
                <Select disabled={!sottocategorie.length && !form.sottocategoria} value={form.sottocategoria} onChange={(e) => set("sottocategoria", e.target.value)}>
                  <option value="">Nessuna</option>
                  {/* una sottocategoria tolta dall'elenco resta scritta nel movimento: si vede e si può togliere */}
                  {form.sottocategoria && !sottocategorie.includes(form.sottocategoria) && <option>{form.sottocategoria}</option>}
                  {sottocategorie.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </div>
            </div>

            {showGroupSelect && (
              <div>
                <Label>Gruppo di spesa</Label>
                <Select value={form.gruppo || spendGroups[0]} onChange={(e) => set("gruppo", e.target.value)}>
                  {spendGroups.map((g) => <option key={g} value={g}>{g}</option>)}
                </Select>
              </div>
            )}

            <div className="min-w-0">
              <Label>Tag</Label>
              <Input placeholder="es. vacanza..." value={form.tags} onChange={(e) => set("tags", e.target.value)} />
            </div>
            {semplice && form.tipo === "spesa" && !data.credits.some((c) => c.movimentoId === tx.id) && (
              <BtnGhost type="button" data-modal-check className="w-full" onClick={() => submit("dividi")}>
                <UsersRound className="h-4 w-4" aria-hidden="true" />Dividi con qualcuno
              </BtnGhost>
            )}
          </>
        )}
      </div>
      {/* SEZIONE PULSANTI */}
      <div className="modal-actions flex flex-row justify-between items-center mt-6 w-full gap-2">
        <div className="flex shrink-0 gap-2">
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
          {semplice && (
            <BtnGhost
              type="button"
              onClick={() => onDuplicate({ ...form, conto: aperto(form.conto), contoDest: aperto(form.contoDest), id: undefined, data: todayISO(), contaDal: undefined, ricevuta: undefined, tags: elencoTag.filter((t) => !t.startsWith("Da prendere ")) })}
            >
              Duplica
            </BtnGhost>
          )}
        </div>
        <div className="flex flex-row items-center gap-2 sm:gap-3 shrink-0">
          <BtnGhost onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary onClick={() => submit()}>{isEdit ? "Salva movimento" : isTr ? "Trasferisci" : form.tipo === "entrata" ? "Aggiungi entrata" : "Aggiungi spesa"}</BtnPrimary>
        </div>
      </div>
    </Modal>
  );
}
