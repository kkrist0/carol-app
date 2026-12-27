import { useState, useRef, useMemo } from "react";
import { Copy, GripVertical, Plus, Trash2, X } from "lucide-react";
import { dropCategory, eur, getCategoryGroups, uid } from "../utils/helpers";
import { EMOJI_SET } from "../config/constants";
import { Card } from "../components/ui/Card";
import { BtnPrimary, BtnGhost } from "../components/ui/Buttons";
import { Input, Label } from "../components/ui/Forms";
import Modal from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { ColorPicker, EmojiPicker } from "../components/ui/SwatchPicker";

export function CategoriePage({
  data,
  update,
  notify,
  setConfirmDlg,
  txs,
  setCatEditor,
}) {
  const [newGroup, setNewGroup] = useState("");
  const dragId = useRef(null);
  const dragModeRef = useRef("move");
  const [dragOver, setDragOver] = useState(null);

  const usage = useMemo(() => {
    const m = {};
    txs.forEach((t) => {
      if (t.categoria) m[t.categoria] = (m[t.categoria] || 0) + 1;
    });
    return m;
  }, [txs]);

  const byGroup = useMemo(() => {
    const m = {};
    data.groups.forEach((g) => (m[g] = []));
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

  const onDrop = (targetId, targetGroup) => {
    const id = dragId.current;
    const mode = dragModeRef.current;
    dragId.current = null;
    dragModeRef.current = "move";
    setDragOver(null);
    if (!id || id === targetId) return;
    update((d) => {
      const ordered = [...d.categories].sort((a, b) => a.ordine - b.ordine);
      const dragged = ordered.find((c) => c.id === id);
      if (!dragged) return d;
      const rest = ordered.filter((c) => c.id !== id);
      const groups = getCategoryGroups(dragged).filter(Boolean);
      const nextGroups =
        mode === "copy"
          ? [...new Set([...groups, targetGroup].filter(Boolean))]
          : groups.includes(targetGroup)
          ? groups.filter((g) => g !== targetGroup && g !== "")
          : [targetGroup];
      dragged.gruppo = nextGroups.join("|");
      const idx = targetId
        ? rest.findIndex((c) => c.id === targetId)
        : rest.length;
      rest.splice(idx < 0 ? rest.length : idx, 0, dragged);
      rest.forEach((c, i) => {
        const orig = d.categories.find((x) => x.id === c.id);
        orig.ordine = i;
        orig.gruppo = c.gruppo;
      });
      return d;
    });
  };

  const removeCatFromGroup = (c, g) => {
    const groups = getCategoryGroups(c).filter((x) => x !== g);
    const msg = groups.length
      ? `Rimuovere "${c.nome}" solo dal gruppo "${g}"? Rimarrà disponibile nei gruppi: ${groups.join(", ")}.`
      : `Rimuovere "${c.nome}" da "${g}"? Non resterà in nessun gruppo, quindi verrà eliminata completamente.`;
    setConfirmDlg({
      msg,
      onOk: () => {
        update((d) => {
          const cat = d.categories.find((x) => x.id === c.id);
          if (!cat) return d;
          const nextGroups = getCategoryGroups(cat).filter((x) => x !== g);
          if (nextGroups.length) {
            cat.gruppo = nextGroups.join("|");
          } else {
            dropCategory(d, c.id);
          }
          return d;
        });
        notify(
          groups.length ? `Categoria rimossa da "${g}"` : `Categoria eliminata`
        );
      },
    });
  };

  const deleteGroup = (g) => {
    if ((byGroup[g] || []).length) {
      notify("Sposta o elimina prima le categorie del gruppo");
      return;
    }
    setConfirmDlg({
      msg: `Eliminare il gruppo vuoto "${g}"?`,
      onOk: () =>
        update((d) => {
          d.groups = d.groups.filter((x) => x !== g);
          return d;
        }),
    });
  };

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Categorie">
        <BtnPrimary onClick={() => setCatEditor({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuova</BtnPrimary>
      </PageHeader>
      <p className="mb-4 text-sm text-muted">
        Tocca una categoria per modificarla. Con il mouse puoi trascinarla in un altro gruppo, o trascinare l’icona di copia per aggiungerla a un secondo gruppo.
      </p>

      {data.groups.map((g) => (
        <Card key={g} className="mb-4 p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-lg text-ink">
              {g}
            </h2>
            <button
              onClick={() => deleteGroup(g)}
              className="-my-3 -mr-2 min-h-11 px-2 text-sm text-muted hover:text-down"
            >
              Elimina gruppo
            </button>
          </div>
          <div
            className="space-y-1"
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onDrop(null, g)}
          >
            {(byGroup[g] || []).map((c) => (
              <div
                key={c.id}
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  dragId.current = c.id;
                  dragModeRef.current = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOver(c.id);
                }}
                onDragLeave={() =>
                  setDragOver((x) => (x === c.id ? null : x))
                }
                onDrop={(e) => {
                  e.stopPropagation();
                  onDrop(c.id, g);
                }}
                onClick={() => setCatEditor({ cat: c })}
                className={`group flex items-center gap-3 p-2 rounded-[10px] cursor-grab active:cursor-grabbing transition-all border ${
                  dragOver === c.id
                    ? "border-accent bg-accent-soft"
                    : "border-transparent hover:bg-field-muted"
                }`}
              >
                <GripVertical className="hidden h-4 w-4 shrink-0 text-muted sm:block" aria-hidden="true" />
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-base" style={{ background: c.colore + "33" }}>
                  {c.icona}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] text-ink">{c.nome}</p>
                  <p className="truncate text-xs text-muted">
                    {[
                      c.sottocategorie.length
                        ? `${c.sottocategorie.length} sottocategorie`
                        : null,
                      data.budgets[c.id]
                        ? `budget ${eur(data.budgets[c.id])}`
                        : null,
                      usage[c.id]
                        ? `${usage[c.id]} movimenti`
                        : "mai usata",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                <span
                  draggable
                  title="Trascina per aggiungere questo gruppo"
                  onDragStart={(e) => {
                    e.stopPropagation();
                    dragId.current = c.id;
                    dragModeRef.current = "copy";
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOver(c.id);
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    onDrop(c.id, g);
                  }}
                  className="hidden h-9 w-9 shrink-0 cursor-copy place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink sm:grid"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeCatFromGroup(c, g);
                  }}
                  aria-label={`Rimuovi ${c.nome} da ${g}`}
                  title={`Rimuovi da ${g}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-down/10 hover:text-down"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
            {(byGroup[g] || []).length === 0 && (
              <p className="text-xs text-muted py-2 px-2">
                Gruppo vuoto: trascina qui una categoria.
              </p>
            )}
          </div>
        </Card>
      ))}

      <Card className="p-4">
        <h2 className="mb-3 font-display text-lg text-ink">Nuovo gruppo</h2>
        <div className="flex gap-3">
          <Input
            placeholder="es. Famiglia, Auto, Business…"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
          />
          <BtnPrimary
            onClick={() => {
              const g = newGroup.trim();
              if (!g || data.groups.includes(g)) return;
              update((d) => {
                d.groups.push(g);
                return d;
              });
              setNewGroup("");
              notify(`Gruppo "${g}" creato`);
            }}
          >
            Crea
          </BtnPrimary>
        </div>
      </Card>
    </div>
  );
}

export function CatModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <CatForm key={props.cat?.id || "new"} {...props} /> : null;
}

function CatForm({
  open,
  cat,
  prefillName,
  prefillGroup,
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
      : prefillGroup
      ? [prefillGroup]
      : data.groups[0]
      ? [data.groups[0]]
      : [];
    return {
      nome: cat?.nome || prefillName || "",
      gruppi: initialGroups,
      icona: cat?.icona || "✨",
      colore: cat?.colore || "#8B9DF9",
      sottocategorie: [...(cat?.sottocategorie || [])],
      budget:
        cat?.id && data.budgets[cat.id]
          ? String(data.budgets[cat.id])
          : "",
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const addSub = () => {
    const s = subInput.trim();
    if (!s || f.sottocategorie.includes(s)) return;
    set("sottocategorie", [...f.sottocategorie, s]);
    setSubInput("");
  };

  const save = () => {
    if (!f.nome.trim()) return;
    let id = cat?.id;
    update((d) => {
      const gruppi = (f.gruppi || []).filter(Boolean);
      if (isEdit) {
        const c = d.categories.find((x) => x.id === id);
        Object.assign(c, {
          nome: f.nome.trim(),
          gruppo: gruppi.join("|"),
          icona: f.icona,
          colore: f.colore,
          sottocategorie: f.sottocategorie,
        });
      } else {
        id = uid();
        d.categories.push({
          id,
          nome: f.nome.trim(),
          gruppo: gruppi.join("|"),
          icona: f.icona,
          colore: f.colore,
          sottocategorie: f.sottocategorie,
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
      msg: n
        ? `"${cat.nome}" è usata in ${n} movimenti: resteranno nello storico come "Senza categoria". Eliminare la categoria?`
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
          <div
            className="flex flex-wrap gap-2 mt-1"
            data-modal-invalid={String(f.gruppi.length === 0)}
            data-modal-message="Seleziona almeno un gruppo per la categoria."
          >
            {data.groups.map((g) => (
              <label
                key={g}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-full border text-xs transition-all ${
                  f.gruppi.includes(g)
                    ? "border-accent bg-accent-soft text-ink"
                    : "border-line bg-raised text-muted"
                }`}
              >
                <input
                  type="checkbox"
                  checked={f.gruppi.includes(g)}
                  onChange={(e) =>
                    set(
                      "gruppi",
                      e.target.checked
                        ? [...f.gruppi, g]
                        : f.gruppi.filter((x) => x !== g)
                    )
                  }
                />
                <span>{g}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4">
        <Label>Icona</Label>
        <EmojiPicker icons={EMOJI_SET} value={f.icona} onChange={(icon) => set("icona", icon)} className="grid-cols-8 sm:grid-cols-11">
          <input
            value={f.icona}
            onChange={(e) => set("icona", e.target.value)}
            maxLength={4}
            className="aspect-square rounded-[10px] bg-raised border border-line text-center text-base outline-none focus:border-accent min-w-0"
            title="Emoji personalizzata"
          />
        </EmojiPicker>
      </div>
      <div className="mt-4">
        <Label>Colore</Label>
        <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
      </div>
      <div className="mt-4">
        <Label>Sottocategorie</Label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {f.sottocategorie.map((s) => (
            <span
              key={s}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-raised border border-line text-ink"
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
                <X className="h-3.5 w-3.5" aria-hidden="true" />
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
            onKeyDown={(e) => e.key === "Enter" && addSub()}
          />
          <BtnGhost onClick={addSub}>Aggiungi</BtnGhost>
        </div>
      </div>
      <div className="mt-4">
        <Label>Budget mensile (opzionale)</Label>
        <Input
          type="number"
          placeholder="es. 150"
          value={f.budget}
          onChange={(e) => set("budget", e.target.value)}
        />
      </div>
      <div className="modal-actions flex items-center gap-3 mt-6">
        {isEdit && (
          <button
            onClick={remove}
            className="text-xs text-down hover:text-down transition-colors"
          >
            Elimina categoria
          </button>
        )}
        <div className="flex-1" />
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={save}>
          {isEdit ? "Salva modifiche" : "Crea categoria"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
