import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { budgetKey, eur, getCategoryGroups, labelMk, monthKey } from "../utils/helpers";
import { budgetStatus } from "../utils/finance";
import { Card } from "../components/ui/Card";
import { Dot } from "../components/ui/ListRow";
import { Input, Label, Select } from "../components/ui/Forms";
import { BtnDanger, BtnGhost, BtnModifica, BtnPrimary } from "../components/ui/Buttons";
import { EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Meter } from "../components/ui/Meter";
import Modal from "../components/ui/Modal";
import { MonthNavigator } from "../components/shared/MonthNavigator";

export function BudgetPage({ data, update, cur, catById, notify, selMonth, setSelMonth, minYear, openMovimenti }) {
  const [form, setForm] = useState(null); // null | { key?, categoria, sotto, limite }
  const spendCats = data.categories.filter((c) => !getCategoryGroups(c).includes("Entrate"));
  const selectedCat = spendCats.find((c) => c.id === form?.categoria);
  const chiave = form && budgetKey(form.categoria, form.sotto);
  const doppio = Boolean(form) && chiave !== form.key && data.budgets[chiave] != null;
  const { righe: budget, totale, speso } = budgetStatus(data.budgets, cur.mt);
  const righe = budget.map((r) => {
    const c = catById[r.categoryId];
    return { ...r, c, nome: `${c?.nome || "Categoria eliminata"}${r.subcategory ? ` › ${r.subcategory}` : ""}` };
  });

  const salva = (e) => {
    e.preventDefault();
    if (doppio) return;
    const limite = Number(form.limite);
    update((d) => {
      if (form.key && form.key !== chiave) delete d.budgets[form.key];
      d.budgets[chiave] = limite;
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
          <Card key={r.key} hover className="relative">
            <button type="button" onClick={() => openMovimenti({ pmode: "mese", pMk: selMonth, fCat: r.categoryId, fTipo: "spesa", fSub: r.subcategory })} className="flex h-full w-full flex-col rounded-2xl p-4 text-left sm:p-6">
              <span className="flex min-h-6 items-center gap-2 pr-28 text-body font-semibold text-ink"><Dot color={r.c?.colore || "var(--muted)"} />{r.nome}</span>
              <span className="mt-2 text-sm tabular-nums text-muted">Speso {eur(r.speso)} di {eur(r.limite)}</span>
              <Meter className="mt-2 h-2 w-full" label={`Budget ${r.nome}`} max={r.limite} segments={[{ key: "speso", value: r.speso, color: colore(r) }]} />
              <span className="mt-2 flex w-full flex-wrap justify-between gap-x-3 text-sm">
                <span className={r.speso > r.limite ? "text-down" : "text-muted"}>{r.speso > r.limite ? `Sforato di ${eur(r.speso - r.limite)}` : `Restano ${eur(r.limite - r.speso)}`}</span>
                <span className="font-semibold text-accent-ink">Vedi i movimenti</span>
              </span>
            </button>
            <BtnModifica nome={`il budget ${r.nome}`} onClick={() => setForm({ key: r.key, categoria: r.categoryId, sotto: r.subcategory, limite: String(r.limite) })} className="absolute right-2 top-1.5 sm:right-3 sm:top-3.5" />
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
              <Select required data-modal-invalid={String(doppio)} data-modal-message="Esiste già un budget per questa categoria: modifica quello." value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value, sotto: "" })}>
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
