import { useState, useRef, useMemo, useEffect } from "react";
import { GripVertical, Plus, Trash2, X } from "lucide-react";
import { budgetKey, dropCategory, eur, getCategoryGroups, moveCategory, quanti, renameSubcategory, uid } from "../utils/helpers";
import { CATEGORY_GROUPS } from "../config/constants";
import { Card } from "../components/ui/Card";
import { BtnPrimary, BtnGhost, BtnDanger } from "../components/ui/Buttons";
import { Input, Label } from "../components/ui/Forms";
import Modal from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { ColorPicker } from "../components/ui/SwatchPicker";
import { Dot } from "../components/ui/ListRow";
import { Dettagli } from "../components/ui/Dettagli";

const CHIP = "relative inline-flex min-h-8 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-xs after:absolute after:inset-x-0 after:-inset-y-1.5";

export function CategoriePage({
  data,
  update,
  notify,
  txs,
  setCatEditor,
  openMovimenti,
}) {
  const drag = useRef(null); // { id, group, pointer, x, y, y0, frame }
  const [preso, setPreso] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [groupsFor, setGroupsFor] = useState(null);
  const [subFor, setSubFor] = useState(null); // { cat, sub }: senza `sub` se ne aggiunge una

  const usage = useMemo(() => {
    const m = {};
    txs.forEach((t) => {
      if (t.categoria) m[t.categoria] = (m[t.categoria] || 0) + 1;
    });
    return m;
  }, [txs]);

  const byGroup = useMemo(() => {
    const m = {};
    CATEGORY_GROUPS.forEach((g) => (m[g] = []));
    [...data.categories]
      .sort((a, b) => a.ordine - b.ordine)
      .forEach((c) => {
        const groups = getCategoryGroups(c);
        groups.forEach((g) => {
          (m[g] = m[g] || []).push(c);
        });
      });
    return m;
  }, [data]);

  // un solo trascinamento per mouse, trackpad e dito: si parte dalla maniglia
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), []);
  const sotto = ({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const group = el?.closest("[data-group]")?.dataset.group;
    return group ? { id: el.closest("[data-cat]")?.dataset.cat || null, group } : null;
  };
  const molla = () => {
    cancelAnimationFrame(drag.current?.frame);
    drag.current = null;
    setPreso(null);
    setDragOver(null);
  };
  const prendi = (e, id, group) => {
    if (e.button !== 0) return;
    e.preventDefault(); // col mouse selezionerebbe il testo
    e.currentTarget.setPointerCapture(e.pointerId);
    molla();
    const main = e.currentTarget.closest("main");
    const mio = { id, group, pointer: e.pointerId, x: e.clientX, y: e.clientY, y0: e.clientY };
    drag.current = mio;
    setPreso(id);
    setDragOver(id);
    // vicino a un bordo la pagina scorre anche a dito fermo, ma solo se ci si è andati apposta
    const scorri = () => {
      const passo = mio.y < 120 && mio.y < mio.y0 - 8 ? -8 : mio.y > window.innerHeight - 120 && mio.y > mio.y0 + 8 ? 8 : 0;
      if (passo) {
        main.scrollTop += passo;
        setDragOver(sotto(mio)?.id ?? null);
      }
      mio.frame = requestAnimationFrame(scorri);
    };
    scorri();
  };
  const muovi = (e) => {
    if (drag.current?.pointer !== e.pointerId) return;
    Object.assign(drag.current, { x: e.clientX, y: e.clientY });
    setDragOver(sotto(drag.current)?.id ?? null);
  };
  const lascia = (e) => {
    if (drag.current?.pointer !== e.pointerId) return;
    const { id, group } = drag.current;
    const arrivo = e.type === "pointerup" && sotto({ x: e.clientX, y: e.clientY });
    molla();
    if (arrivo && arrivo.id !== id) sposta(id, group, arrivo.id, arrivo.group);
  };
  const sposta = (id, daGruppo, meta, aGruppo) => {
    const prima = new Map(data.categories.map((c) => [c.id, { ordine: c.ordine, gruppo: c.gruppo }]));
    update((d) => moveCategory(d, id, daGruppo, meta, aGruppo));
    const nome = data.categories.find((c) => c.id === id).nome;
    // lasciata nello spazio vuoto del gruppo va in fondo
    const posto = meta ? byGroup[aGruppo].findIndex((c) => c.id === meta) + 1 : byGroup[aGruppo].length;
    notify(daGruppo === aGruppo ? `${nome} spostata al posto ${posto}` : `${nome} spostata in ${aGruppo}`, {
      undo: () => update((d) => { d.categories.forEach((c) => Object.assign(c, prima.get(c.id))); return d; }),
    });
  };
  // da tastiera: frecce su e giù dalla maniglia, dentro il gruppo; per cambiare gruppo c'è "Gruppi"
  const conFrecce = (e, id, group) => {
    const passo = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const vicina = byGroup[group][byGroup[group].findIndex((c) => c.id === id) + passo];
    if (!vicina) return;
    const maniglia = e.currentTarget;
    sposta(id, group, vicina.id, group);
    requestAnimationFrame(() => maniglia.focus()); // spostando la riga il browser toglie il fuoco
  };

  const saveGroups = (cat, groups) => {
    const prima = cat.gruppo;
    const scrivi = (gruppo) => update((d) => {
      const found = d.categories.find((x) => x.id === cat.id);
      if (found) found.gruppo = gruppo;
      return d;
    });
    scrivi(groups.join("|"));
    setGroupsFor(null);
    notify("Gruppi aggiornati", { undo: () => scrivi(prima) });
  };

  const saveSub = (cat, prima, nome) => {
    update((d) => {
      if (prima) renameSubcategory(d, cat.id, prima, nome);
      else d.categories.find((x) => x.id === cat.id)?.sottocategorie.push(nome);
      return d;
    });
    setSubFor(null);
    notify(prima ? "Sottocategoria rinominata" : "Sottocategoria aggiunta");
  };

  const removeSub = (cat, sub) => {
    const posto = cat.sottocategorie.indexOf(sub);
    const key = budgetKey(cat.id, sub);
    const budget = data.budgets[key];
    const usata = [...data.transactions, ...(data.recurringPayments || [])].filter((x) => x.categoria === cat.id && x.sottocategoria === sub);
    const ids = new Set(usata.map((x) => x.id));
    update((d) => {
      renameSubcategory(d, cat.id, sub);
      return d;
    });
    setSubFor(null);
    const movimenti = data.transactions.filter((t) => ids.has(t.id) && !t.deletedAt).length;
    notify(movimenti ? `Sottocategoria eliminata: ${quanti(movimenti, "movimento resta", "movimenti restano")} in ${cat.nome}` : "Sottocategoria eliminata", {
      undo: () => update((d) => {
        const found = d.categories.find((x) => x.id === cat.id);
        if (found && !found.sottocategorie.includes(sub)) found.sottocategorie.splice(posto, 0, sub);
        for (const x of [...d.transactions, ...(d.recurringPayments || [])]) if (ids.has(x.id)) x.sottocategoria = sub;
        if (budget !== undefined) d.budgets[key] = budget;
        return d;
      }),
    });
  };

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Categorie" primary={<BtnPrimary onClick={() => setCatEditor({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuova categoria</BtnPrimary>} />
      <p className="mb-4 text-sm text-muted">
        Scegli una categoria o una sottocategoria per modificarla. Con «Gruppi» sposti la categoria o la metti in più gruppi.
        {" "}Trascinala dai puntini per spostarla o riordinarla.
      </p>

      {/* due colonne sugli schermi larghi: mentre trascini vedi dove arrivi */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {CATEGORY_GROUPS.map((g) => (
        // si può lasciare su tutto il riquadro, non solo sulle righe
        <div key={g} data-group={g} className="[&>*]:h-full">
        <Card className="p-4 sm:p-6">
          <h2 className="mb-2 font-display text-lg text-ink">{g}</h2>
          <div className="space-y-1">
            {(byGroup[g] || []).map((c) => (
              <div
                key={c.id}
                data-cat={c.id}
                className={`group p-2 rounded-xl transition-all border ${preso === c.id ? "opacity-50 " : ""}${
                  dragOver === c.id
                    ? "border-accent bg-accent-soft"
                    : "border-transparent hover:bg-field-muted"
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-3">
                <button type="button" aria-label={`Sposta ${c.nome} con le frecce su e giù`} onKeyDown={(e) => conFrecce(e, c.id, g)} onPointerDown={(e) => prendi(e, c.id, g)} onPointerMove={muovi} onPointerUp={lascia} onPointerCancel={lascia} onContextMenu={(e) => e.preventDefault()} className="-mx-2 grid h-11 w-8 shrink-0 cursor-grab touch-none select-none active:cursor-grabbing place-items-center text-muted">
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setCatEditor({ cat: c })} className="flex min-h-11 min-w-0 flex-1 basis-20 items-center gap-3 rounded-xl text-left">
                <Dot color={c.colore} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">{c.nome}</span>
                  <span className="block truncate text-xs text-muted">
                    {[
                      data.budgets[c.id]
                        ? `budget ${eur(data.budgets[c.id])}`
                        : null,
                      usage[c.id] ? null : "mai usata",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
                </button>
                <div className="ml-auto flex items-center gap-3">
                {usage[c.id] > 0 && (
                  <button type="button" onClick={() => openMovimenti({ fCat: c.id })} aria-label={`${usage[c.id]} mov. di ${c.nome}: apri`} className="min-h-11 shrink-0 rounded-full px-2 text-xs tabular-nums text-muted hover:text-ink hover:underline">
                    {usage[c.id]} mov.
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGroupsFor(c)}
                  aria-label={`Gruppi di ${c.nome}`}
                  className="min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-accent-ink hover:underline"
                >
                  Gruppi
                </button>
                </div>
                </div>
                {/* rientrate fino al nome della categoria */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-3 py-1 pl-10 sm:pl-11">
                  {c.sottocategorie.map((sub) => (
                    <button key={sub} type="button" onClick={() => setSubFor({ cat: c, sub })} aria-label={`Modifica la sottocategoria ${sub} di ${c.nome}`} className={`${CHIP} max-w-full border-line bg-raised text-ink hover:border-edge`}>
                      <span className="truncate">{sub}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => setSubFor({ cat: c })} aria-label={`Nuova sottocategoria di ${c.nome}`} className={`${CHIP} border-dashed border-edge text-muted hover:text-ink`}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {c.sottocategorie.length === 0 && "Sottocategoria"}
                  </button>
                </div>
              </div>
            ))}
            {(byGroup[g] || []).length === 0 && (
              <p className="text-xs text-muted py-2 px-2">
                Gruppo vuoto.
                {" "}Trascina qui una categoria.
              </p>
            )}
          </div>
        </Card>
        </div>
      ))}
      </div>

      {groupsFor && <GroupsModal cat={groupsFor} onClose={() => setGroupsFor(null)} onSave={saveGroups} />}
      {subFor && <SubModal {...subFor} onClose={() => setSubFor(null)} onSave={saveSub} onDelete={removeSub} />}
    </div>
  );
}

/** Le spunte dei gruppi: i nuovi vanno in coda, perché il primo decide come si contano i movimenti. */
function GroupChecks({ value, onChange }) {
  return (
    <div
      className="grid grid-cols-2 gap-2 mt-1"
      data-modal-invalid={String(value.length === 0)}
      data-modal-message="Seleziona almeno un gruppo per la categoria."
    >
      {CATEGORY_GROUPS.map((g) => (
        <label
          key={g}
          className={`flex min-h-10 items-center gap-2 px-3 rounded-full border text-xs transition-all ${
            value.includes(g)
              ? "border-accent bg-accent-soft text-ink"
              : "border-line bg-raised text-muted"
          }`}
        >
          <input
            type="checkbox"
            checked={value.includes(g)}
            onChange={(e) => onChange(e.target.checked ? [...value, g] : value.filter((x) => x !== g))}
          />
          <span>{g}</span>
        </label>
      ))}
    </div>
  );
}

function GroupsModal({ cat, onClose, onSave }) {
  const [groups, setGroups] = useState(() => getCategoryGroups(cat));
  return (
    <Modal open onClose={onClose} title={`Gruppi di ${cat.nome}`}>
      <p className="mb-2 text-sm text-muted">Scegline uno per spostarla, più di uno per averla in tutti quelli selezionati.</p>
      <GroupChecks value={groups} onChange={setGroups} />
      <div className="modal-actions mt-6 flex justify-end gap-2">
        <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary type="button" onClick={() => onSave(cat, groups)}>Salva</BtnPrimary>
      </div>
    </Modal>
  );
}

function SubModal({ cat, sub, onClose, onSave, onDelete }) {
  const [nome, setNome] = useState(sub || "");
  const pulito = nome.trim();
  const doppia = pulito !== sub && cat.sottocategorie.includes(pulito);
  return (
    <Modal open onClose={onClose} title={sub ? `Sottocategoria di ${cat.nome}` : `Nuova sottocategoria di ${cat.nome}`}>
      <div data-modal-invalid={String(!pulito || doppia)} data-modal-message={doppia ? "Questa sottocategoria esiste già." : "Scrivi il nome della sottocategoria."}>
        <Label>Nome</Label>
        <Input required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="es. Bollette luce" />
      </div>
      <div className="modal-actions mt-6 flex justify-end gap-2">
        {sub && <BtnDanger type="button" onClick={() => onDelete(cat, sub)} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
        <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary type="button" onClick={() => (pulito === sub ? onClose() : onSave(cat, sub, pulito))}>Salva</BtnPrimary>
      </div>
    </Modal>
  );
}

export function CatModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <CatForm key={props.cat?.id || "new"} {...props} /> : null;
}

function CatForm({
  open,
  cat,
  onClose,
  data,
  update,
  notify,
  setConfirmDlg,
  onSaved,
}) {
  const isEdit = !!cat?.id;
  const [subInput, setSubInput] = useState("");
  const [f, setF] = useState(() => {
    const initialGroups = getCategoryGroups(cat).length
      ? getCategoryGroups(cat)
      : [CATEGORY_GROUPS[0]];
    return {
      nome: cat?.nome || "",
      gruppi: initialGroups,
      colore: cat?.colore || "#8B9DF9",
      sottocategorie: [...(cat?.sottocategorie || [])],
      budget:
        cat?.id && data.budgets[cat.id]
          ? String(data.budgets[cat.id])
          : "",
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const nuovaSub = subInput.trim();
  const doppia = f.sottocategorie.includes(nuovaSub);
  // quella scritta ma non ancora aggiunta vale lo stesso
  const conNuova = nuovaSub && !doppia ? [...f.sottocategorie, nuovaSub] : f.sottocategorie;
  const addSub = () => {
    if (doppia) return;
    set("sottocategorie", conNuova);
    setSubInput("");
  };

  const save = () => {
    if (!f.nome.trim()) return;
    let id = cat?.id;
    update((d) => {
      const gruppi = (f.gruppi || []).filter(Boolean);
      if (isEdit) {
        const c = d.categories.find((x) => x.id === id);
        const tolte = c.sottocategorie.filter((s) => !conNuova.includes(s));
        Object.assign(c, {
          nome: f.nome.trim(),
          gruppo: gruppi.join("|"),
          colore: f.colore,
          sottocategorie: conNuova,
        });
        // i movimenti e i budget non devono restare sul nome tolto
        tolte.forEach((s) => renameSubcategory(d, id, s));
      } else {
        id = uid();
        d.categories.push({
          id,
          nome: f.nome.trim(),
          gruppo: gruppi.join("|"),
          colore: f.colore,
          sottocategorie: conNuova,
          ordine:
            Math.max(-1, ...d.categories.map((c) => c.ordine)) + 1,
        });
      }
      const b = Number(f.budget);
      if (b > 0) d.budgets[id] = b;
      else delete d.budgets[id];
      return d;
    });
    notify(isEdit ? "Categoria aggiornata" : `Categoria "${f.nome.trim()}" creata`);
    if (onSaved) onSaved(id);
    else onClose();
  };

  const remove = () => {
    const n = data.transactions.filter((t) => t.categoria === cat.id).length;
    setConfirmDlg({
      title: "Eliminare la categoria?",
      ok: "Elimina categoria",
      msg: n
        ? `"${cat.nome}" è usata in ${quanti(n, "movimento, che resterà", "movimenti, che resteranno")} nello storico come "Senza categoria". Eliminare la categoria?`
        : `Eliminare la categoria "${cat.nome}"?`,
      onOk: () => {
        update((d) => {
          dropCategory(d, cat.id);
          return d;
        });
        notify("Categoria eliminata");
        onClose();
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Modifica categoria" : "Nuova categoria"}
      wide
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label>Nome</Label>
          <Input
            required
            data-modal-invalid={String(!f.nome.trim())}
            value={f.nome}
            onChange={(e) => set("nome", e.target.value)}
            placeholder="es. Palestra"
          />
        </div>
        <div>
          <Label>Gruppi</Label>
          <GroupChecks value={f.gruppi} onChange={(gruppi) => set("gruppi", gruppi)} />
        </div>
      </div>
      <Dettagli label="Altri dettagli: colore, sottocategorie, budget" open={isEdit} className="mt-2">
      <div className="mt-2">
        <Label>Colore</Label>
        <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
      </div>
      <div className="mt-4">
        <Label>Sottocategorie</Label>
        <div className="flex flex-wrap gap-2 mb-2">
          {f.sottocategorie.map((s) => (
            <span
              key={s}
              className="flex items-center gap-2 px-3 py-1 rounded-full text-xs bg-raised border border-line text-ink"
            >
              {s}
              <button
                onClick={() =>
                  set(
                    "sottocategorie",
                    f.sottocategorie.filter((x) => x !== s)
                  )
                }
                aria-label={`Rimuovi ${s}`}
                className="grid h-7 w-7 place-items-center rounded-full text-muted hover:text-down"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </span>
          ))}
          {f.sottocategorie.length === 0 && (
            <span className="text-xs text-muted">
              Nessuna: aggiungine quante vuoi.
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="es. Bollette luce"
            value={subInput}
            onChange={(e) => setSubInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(); } }}
          />
          <BtnGhost onClick={addSub}>Aggiungi</BtnGhost>
        </div>
        {doppia && <p role="status" className="mt-1 text-xs text-warn">Questa sottocategoria c'è già.</p>}
      </div>
      <div className="mt-4">
        <Label>Budget mensile € (opzionale)</Label>
        <Input
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          data-modal-message="Il budget deve essere maggiore di zero. Per toglierlo lascia vuoto."
          placeholder="es. 150"
          value={f.budget}
          onChange={(e) => set("budget", e.target.value)}
        />
      </div>
      </Dettagli>
      <div className="modal-actions flex items-center gap-3 mt-6">
        {isEdit && (
          <BtnDanger type="button" onClick={remove}><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>
        )}
        <div className="flex-1" />
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={save}>
          {isEdit ? "Salva categoria" : "Crea categoria"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
