import { useState } from "react";
import { X } from "lucide-react";
import { budgetKey, eur, getCategoryGroups, parseBudgetKey } from "../utils/helpers";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Forms";
import { BtnPrimary } from "../components/ui/Buttons";
import { EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Meter } from "../components/ui/Meter";

export function BudgetPage({ data, update, cur, catById, notify }) {
  const [editCat, setEditCat] = useState("");
  const [editSub, setEditSub] = useState("");
  const [editVal, setEditVal] = useState("");
  const entries = Object.entries(data.budgets || {});
  const spendCats = data.categories.filter((c) => !getCategoryGroups(c).includes("Entrate"));
  const selectedCat = spendCats.find((c) => c.id === editCat);

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <PageHeader title="Budget" />
      <Card className="mb-5 p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <Select value={editCat} onChange={(e) => { setEditCat(e.target.value); setEditSub(""); }} className="flex-1"><option value="">Scegli categoria…</option>{spendCats.map((c) => <option key={c.id} value={c.id}>{c.icona} {c.nome}</option>)}</Select>
          {selectedCat?.sottocategorie?.length > 0 && (
            <Select value={editSub} onChange={(e) => setEditSub(e.target.value)} className="flex-1">
              <option value="">Tutta la categoria</option>
              {selectedCat.sottocategorie.map((sub) => <option key={sub} value={sub}>{sub}</option>)}
            </Select>
          )}
          <Input type="number" min="0.01" step="0.01" placeholder="Limite €" value={editVal} onChange={(e) => setEditVal(e.target.value)} className="sm:w-36" />
          <BtnPrimary onClick={() => { if (!editCat || !(Number(editVal) > 0)) { notify("Scegli una categoria e un limite maggiore di zero"); return; } update((d) => { d.budgets[budgetKey(editCat, editSub)] = Number(editVal); return d; }); setEditCat(""); setEditSub(""); setEditVal(""); notify("Budget aggiornato"); }}>Imposta</BtnPrimary>
        </div>
      </Card>
      <div className="space-y-3">
        {entries.map(([k, limite]) => {
          const { categoryId, subcategory } = parseBudgetKey(k);
          const speso = cur.mt.filter((t) => t.tipo === "spesa" && t.categoria === categoryId && (!subcategory || t.sottocategoria === subcategory)).reduce((s, t) => s + t.importo, 0);
          const over = speso > limite;
          const c = catById[categoryId];
          const nome = `${c?.nome || "Categoria eliminata"}${subcategory ? ` › ${subcategory}` : ""}`;
          return (
            <Card key={k} className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
                <h2 className="min-w-0 text-[15px] font-semibold text-ink">{c?.icona} {nome}</h2>
                <div className="ml-auto flex items-center gap-1">
                  <span className="text-sm tabular-nums text-muted">{eur(speso)} di {eur(limite)}</span>
                  <button type="button" onClick={() => update((d) => { delete d.budgets[k]; return d; })} aria-label={`Elimina il budget ${nome}`} className="-my-3 -mr-3 grid h-11 w-11 place-items-center rounded-full text-muted hover:text-down"><X className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              </div>
              <Meter label={`Budget ${nome}`} max={limite} segments={[{ key: "speso", value: speso, color: over ? "var(--down)" : speso > limite * 0.8 ? "var(--warn)" : c?.colore || "var(--muted)" }]} />
              <p className={`mt-1.5 text-sm ${over ? "text-down" : "text-muted"}`}>{over ? `Sforato di ${eur(speso - limite)}` : `Restano ${eur(limite - speso)}`}</p>
            </Card>
          );
        })}
        {entries.length === 0 && <EmptyState text="Nessun budget impostato. Scegli una categoria qui sopra." />}
      </div>
    </div>
  );
}