import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { budgetKey, eur, getCategoryGroups, labelMk, monthKey, parseBudgetKey } from "../utils/helpers";
import { Card } from "../components/ui/Card";
import { Dot } from "../components/ui/ListRow";
import { Input, Label, Select } from "../components/ui/Forms";
import { BtnDanger, BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Meter } from "../components/ui/Meter";
import Modal from "../components/ui/Modal";
import { MonthNavigator } from "../components/shared/MonthNavigator";

export function BudgetPage({ data, update, cur, catById, notify, selMonth, setSelMonth, minYear, openMovimenti }) {
  const [form, setForm] = useState(null); // null | { key?, categoria, sotto, limite }
  const spendCats = data.categories.filter((c) => !getCategoryGroups(c).includes("Entrate"));
  const selectedCat = spendCats.find((c) => c.id === form?.categoria);
  const righe = Object.entries(data.budgets || {}).map(([key, limite]) => {
    const { categoryId, subcategory } = parseBudgetKey(key);
    const speso = cur.mt
      .filter((t) => t.tipo === "spesa" && t.categoria === categoryId && (!subcategory || t.sottocategoria === subcategory))
      .reduce((s, t) => s + t.importo, 0);
    const c = catById[categoryId];
    return { key, limite, speso, c, categoryId, subcategory, nome: `${c?.nome || "Categoria eliminata"}${subcategory ? ` › ${subcategory}` : ""}` };
  });
  // una sottocategoria con il budget della categoria intera è già contata lì
  const intere = new Set(righe.filter((r) => !r.subcategory).map((r) => r.categoryId));
  const contate = righe.filter((r) => !r.subcategory || !intere.has(r.categoryId));
  const totale = contate.reduce((s, r) => s + r.limite, 0);
  const speso = contate.reduce((s, r) => s + r.speso, 0);

  const salva = (e) => {
    e.preventDefault();
    const limite = Number(form.limite);
    const key = budgetKey(form.categoria, form.sotto);
    update((d) => {
      if (form.key && form.key !== key) delete d.budgets[form.key];
      d.budgets[key] = limite;
      return d;
    });
    notify(form.key ? "Budget aggiornato" : "Budget creato");
    setForm(null);
  };

  const elimina = () => {
    const { key } = form;
    const limite = data.budgets[key];
    update((d) => { delete d.budgets[key]; return d; });
    setForm(null);
    notify("Budget eliminato", { undo: () => update((d) => { d.budgets[key] = limite; return d; }) });
  };

  const nuovo = () => setForm({ categoria: "", sotto: "", limite: "" });
  // shortcut: nei movimenti la sottocategoria si cerca come testo, quindi può entrare una nota che inizia uguale; se dà fastidio, serve un filtro apposta
  const colore = (r) => (r.speso > r.limite ? "var(--down)" : r.speso > r.limite * 0.8 ? "var(--warn)" : r.c?.colore || "var(--muted)");

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Budget"
        secondary={<MonthNavigator value={selMonth} onChange={setSelMonth} max={monthKey(new Date())} minYear={minYear} />}
        primary={<BtnPrimary onClick={nuovo}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo budget</BtnPrimary>}
      />

      {righe.length > 0 && (
        <Card className="mb-4 p-4 sm:p-6">
          <p className="text-sm text-muted">{labelMk(selMonth)}</p>
          <p className={`mt-1 font-display text-2xl tabular-nums ${speso > totale ? "text-down" : "text-ink"}`}>
            {speso > totale ? `Sforato di ${eur(speso - totale)}` : `Restano ${eur(totale - speso)}`}
          </p>
          <Meter className="mt-4 h-3" label="Budget del mese" max={totale} segments={[{ key: "speso", value: speso, color: speso > totale ? "var(--down)" : "var(--ink)" }]} />
          <p className="mt-2 text-sm tabular-nums text-muted">Speso {eur(speso)} su {eur(totale)}</p>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {righe.map((r) => (
          <Card key={r.key} className="flex flex-col">
            <button type="button" onClick={() => setForm({ key: r.key, categoria: r.categoryId, sotto: r.subcategory, limite: String(r.limite) })} aria-label={`Modifica il budget ${r.nome}`} className="block w-full flex-1 rounded-2xl p-4 pb-2 text-left hover:bg-field-muted">
              <span className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
                <span className="flex min-w-0 items-center gap-2 text-body font-semibold text-ink"><Dot color={r.c?.colore || "var(--muted)"} />{r.nome}</span>
                <span className="ml-auto text-sm tabular-nums text-muted">{eur(r.speso)} di {eur(r.limite)}</span>
              </span>
              <Meter label={`Budget ${r.nome}`} max={r.limite} segments={[{ key: "speso", value: r.speso, color: colore(r) }]} />
              <span className={`mt-2 block text-sm ${r.speso > r.limite ? "text-down" : "text-muted"}`}>{r.speso > r.limite ? `Sforato di ${eur(r.speso - r.limite)}` : `Restano ${eur(r.limite - r.speso)}`}</span>
            </button>
            <button type="button" onClick={() => openMovimenti({ pmode: "mese", pMk: selMonth, fCat: r.categoryId, fTipo: "spesa", q: r.subcategory || "" })} aria-label={`Movimenti di ${r.nome}`} className="min-h-11 self-start px-4 pb-2 text-sm font-semibold text-accent-ink hover:underline">Vedi i movimenti</button>
          </Card>
        ))}
        {righe.length === 0 && (
          <Card className="p-4 text-center sm:col-span-full">
            <EmptyState text="Nessun budget impostato. Dai un limite mensile a una categoria di spesa." />
            <BtnGhost onClick={nuovo} className="mb-2">Imposta il primo budget</BtnGhost>
          </Card>
        )}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.key ? "Modifica budget" : "Nuovo budget"}>
        {form && (
          <form onSubmit={salva} noValidate className="space-y-4">
            <div>
              <Label>Categoria</Label>
              <Select required value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value, sotto: "" })}>
                <option value="">Scegli categoria…</option>
                {spendCats.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Select>
            </div>
            {selectedCat?.sottocategorie?.length > 0 && (
              <div>
                <Label>Sottocategoria</Label>
                <Select value={form.sotto} onChange={(e) => setForm({ ...form, sotto: e.target.value })}>
                  <option value="">Tutta la categoria</option>
                  {selectedCat.sottocategorie.map((sub) => <option key={sub} value={sub}>{sub}</option>)}
                </Select>
              </div>
            )}
            <div>
              <Label>Limite al mese (€)</Label>
              <Input required type="number" inputMode="decimal" min="0.01" step="0.01" value={form.limite} onChange={(e) => setForm({ ...form, limite: e.target.value })} />
            </div>
            <div className="modal-actions flex justify-end gap-2">
              {form.key && <BtnDanger type="button" onClick={elimina}><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
              <div className="flex-1" />
              <BtnGhost type="button" onClick={() => setForm(null)}>Annulla</BtnGhost>
              <BtnPrimary type="submit">Salva budget</BtnPrimary>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
