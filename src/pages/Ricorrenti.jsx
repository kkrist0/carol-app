import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Pause, Play, Plus, Trash2 } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/Buttons";
import { Card } from "../components/Card";
import { Input, Label, Select } from "../components/Forms";
import Modal from "../components/Modal";
import { CompanyAutocomplete } from "../components/shared/CompanyAutocomplete";
import { eur, fmtDate, todayISO, uid } from "../utils/helpers";
import { hasLogoDevKey } from "../utils/logoDev";

const FREQUENCIES = [
  { value: "weekly", label: "Ogni settimana" },
  { value: "every28Days", label: "Ogni 28 giorni" },
  { value: "monthly", label: "Ogni mese" },
  { value: "quarterly", label: "Ogni 3 mesi" },
  { value: "yearly", label: "Ogni anno" },
];

function nextOccurrence(date, frequency) {
  const next = new Date(`${date}T12:00:00`);
  if (frequency === "weekly" || frequency === "every28Days") {
    next.setDate(next.getDate() + (frequency === "weekly" ? 7 : 28));
  } else {
    const months = frequency === "quarterly" ? 3 : frequency === "yearly" ? 12 : 1;
    const day = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + months);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(day, lastDay));
  }
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

function finalOccurrence(date, frequency, remainingRates) {
  let finalDate = date;
  for (let rate = 1; rate < remainingRates; rate += 1) {
    finalDate = nextOccurrence(finalDate, frequency);
  }
  return finalDate;
}

export function Ricorrenti({ data, update, notify, setConfirmDlg, quickCreate }) {
  const [editing, setEditing] = useState(null);
  useEffect(() => {
    if (quickCreate?.type !== "ricorrente") return;
    const timer = setTimeout(() => setEditing({}), 0);
    return () => clearTimeout(timer);
  }, [quickCreate]);
  const items = useMemo(
    () => [...(data.recurringPayments || [])].sort((a, b) => a.prossimaData.localeCompare(b.prossimaData)),
    [data.recurringPayments]
  );
  const existingCompanies = useMemo(
    () => [...new Set([
      ...(data.transactions || []).map((transaction) => transaction.compagnia),
      ...items.map((item) => item.compagnia),
    ].filter(Boolean))],
    [data.transactions, items]
  );
  const activeItems = items.filter((item) => item.attivo);
  const monthlyTotal = activeItems.reduce((sum, item) => {
    const monthlyAmount = item.frequenza === "weekly" ? item.importo * 52 / 12
      : item.frequenza === "every28Days" ? item.importo * 365 / 28 / 12
      : item.frequenza === "quarterly" ? item.importo / 3
      : item.frequenza === "yearly" ? item.importo / 12
      : item.importo;
    return sum + monthlyAmount;
  }, 0);

  const recordPayment = (item) => {
    if (!data.accounts.length) {
      notify("Aggiungi un conto prima di registrare il pagamento");
      return;
    }
    update((d) => {
      const current = d.recurringPayments.find((entry) => entry.id === item.id);
      if (!current) return d;
      d.transactions.unshift({
        id: uid(),
        tipo: "spesa",
        importo: current.importo,
        data: todayISO(),
        categoria: current.categoria || null,
        sottocategoria: current.sottocategoria || "",
        compagnia: current.compagnia || undefined,
        conto: current.conto || d.accounts[0].id,
        metodo: "Addebito",
        note: `Pagamento ricorrente: ${current.nome}`,
        tags: [],
      });
      d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      if (Number.isInteger(current.rateRimanenti) && current.rateRimanenti > 0) {
        current.rateRimanenti -= 1;
      }
      if (current.rateRimanenti === 0) {
        current.attivo = false;
      } else {
        current.prossimaData = nextOccurrence(current.prossimaData, current.frequenza);
      }
      return d;
    });
    notify(item.rateRimanenti === 1
      ? `Ultima rata di ${item.nome} registrata: finanziamento completato`
      : `Pagamento di ${item.nome} registrato`);
  };

  const toggleActive = (item) => update((d) => {
    const current = d.recurringPayments.find((entry) => entry.id === item.id);
    if (current) current.attivo = !current.attivo;
    return d;
  });

  const deleteItem = (item) => setConfirmDlg({
    msg: `Eliminare il pagamento ricorrente "${item.nome}"?`,
    onOk: () => {
      update((d) => {
        d.recurringPayments = d.recurringPayments.filter((entry) => entry.id !== item.id);
        return d;
      });
      notify("Pagamento ricorrente eliminato");
    },
  });

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <header className="mb-5 flex items-end justify-between gap-3" style={{ animation: "fadeUp .5s both" }}>
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Spese programmate</p>
          <h1 className="font-display text-xl sm:text-2xl text-white mt-1">Pagamenti ricorrenti</h1>
        </div>
        <BtnPrimary onClick={() => setEditing({})}><Plus className="w-4 h-4 inline mr-1" />Nuovo</BtnPrimary>
      </header>
      <Card className="p-4 mb-5 flex items-center justify-between gap-3" hover={false}>
        <div>
          <p className="text-xs text-slate-400">Impegno mensile stimato</p>
          <p className="font-display text-xl text-white mt-1">{eur(monthlyTotal)}</p>
        </div>
        <CalendarClock className="w-6 h-6 text-indigo-300" />
      </Card>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((item, index) => {
          const overdue = item.attivo && item.prossimaData < todayISO();
          const completed = item.rateRimanenti === 0;
          return (
            <Card key={item.id} className="p-5 relative overflow-hidden flex flex-col" delay={60 + index * 50}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-white truncate">{item.nome}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {FREQUENCIES.find((frequency) => frequency.value === item.frequenza)?.label || "Ogni mese"}
                    {" · "}{data.accounts.find((account) => account.id === item.conto)?.nome || "Conto non disponibile"}
                  </p>
                  {Number.isInteger(item.rateRimanenti) && item.rateRimanenti > 0 && (
                    <>
                      <div className="flex items-baseline gap-1 mt-1 text-xs">
  <p className="text-indigo-300">
    {item.rateRimanenti} {item.rateRimanenti === 1 ? "rata rimanente" : "rate rimanenti"}
  </p>
  <span className="text-slate-400">
    · {eur(item.importo * item.rateRimanenti)}
  </span>
</div>
                    </>
                  )}
                </div>
                <p className="text-white tabular-nums font-medium shrink-0">{eur(item.importo)}</p>
              </div>
              <div className="mt-auto pt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className={`text-xs ${overdue ? "text-rose-300" : "text-slate-400"}`}>
                    {item.attivo ? `${overdue ? "Scaduto · " : "Prossimo · "}${fmtDate(item.prossimaData)}` : completed ? "Finanziamento completato" : "In pausa"}
                  </p>
                  {Number.isInteger(item.rateRimanenti) && item.rateRimanenti > 0 && (
                    <p className="text-xs text-slate-400">Termine · {fmtDate(finalOccurrence(item.prossimaData, item.frequenza, item.rateRimanenti))}</p>
                  )}
                </div>
                {!item.attivo && <span className={`text-[10px] uppercase tracking-wider ${completed ? "text-emerald-300" : "text-slate-500"}`}>{completed ? "Completato" : "Sospeso"}</span>}
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {item.attivo && (
                  <BtnPrimary onClick={() => recordPayment(item)} className="px-3! py-1.5! text-xs!">
                    <Check className="w-3.5 h-3.5 inline mr-1" />Segna pagato
                  </BtnPrimary>
                )}
                <BtnGhost onClick={() => setEditing(item)} className="px-3! py-1.5! text-xs!">Modifica</BtnGhost>
                {!completed && (
                  <button onClick={() => toggleActive(item)} className="text-xs text-slate-500 hover:text-white px-2">
                    {item.attivo ? <><Pause className="w-3.5 h-3.5 inline mr-1" />Pausa</> : <><Play className="w-3.5 h-3.5 inline mr-1" />Riattiva</>}
                  </button>
                )}
                <button onClick={() => deleteItem(item)} aria-label={`Elimina ${item.nome}`} className="ml-auto text-slate-600 hover:text-rose-300 p-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </Card>
          );
        })}
        {!items.length && (
          <Card className="p-6 sm:col-span-2 xl:col-span-3 text-center" hover={false}>
            <CalendarClock className="w-8 h-8 text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-300">Nessun pagamento ricorrente</p>
            <p className="text-xs text-slate-500 mt-1">Aggiungi abbonamenti, bollette o altre spese periodiche.</p>
          </Card>
        )}
      </div>
      {editing && (
        <RecurringModal
          key={editing.id || "new"}
          entry={editing}
          categories={data.categories}
          accounts={data.accounts}
          existingCompanies={existingCompanies}
          onClose={() => setEditing(null)}
          onSave={(entry) => {
            update((d) => {
              const index = d.recurringPayments.findIndex((current) => current.id === entry.id);
              if (index >= 0) {
                const previous = d.recurringPayments[index];
                d.recurringPayments[index] = {
                  ...entry,
                  attivo: previous.rateRimanenti === 0 && entry.rateRimanenti !== 0 ? true : entry.attivo,
                };
              }
              else d.recurringPayments.push(entry);
              return d;
            });
            notify(editing.id ? "Pagamento aggiornato" : "Pagamento ricorrente creato");
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function RecurringModal({ entry, categories, accounts, existingCompanies, onClose, onSave }) {
  const [form, setForm] = useState(() => ({
    nome: entry?.nome || "",
    importo: entry?.importo ?? "",
    frequenza: entry?.frequenza || "monthly",
    prossimaData: entry?.prossimaData || todayISO(),
    categoria: entry?.categoria || "",
    sottocategoria: entry?.sottocategoria || "",
    compagnia: entry?.compagnia || "",
    conto: entry?.conto || accounts[0]?.id || "",
    rateRimanenti: entry?.rateRimanenti ?? "",
    attivo: entry?.attivo ?? true,
  }));
  if (!entry) return null;
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const selectedCategory = categories.find((category) => category.id === form.categoria);
  const hasLogoDev = hasLogoDevKey();
  const save = (event) => {
    event.preventDefault();
    if (!form.nome.trim() || Number(form.importo) <= 0 || !form.prossimaData || !form.conto) return;
    const rateRimanenti = form.rateRimanenti === "" ? null : Number(form.rateRimanenti);
    if (rateRimanenti !== null && (!Number.isInteger(rateRimanenti) || rateRimanenti < 0 || (rateRimanenti === 0 && entry.rateRimanenti !== 0))) return;
    onSave({
      id: entry.id || uid(),
      ...form,
      nome: form.nome.trim(),
      importo: Number(form.importo),
      rateRimanenti,
      categoria: form.categoria || null,
      sottocategoria: selectedCategory?.sottocategorie?.includes(form.sottocategoria) ? form.sottocategoria : "",
      compagnia: form.compagnia.trim() || undefined,
    });
  };
  return (
    <Modal open onClose={onClose} title={entry.id ? "Modifica pagamento ricorrente" : "Nuovo pagamento ricorrente"}>
      <form onSubmit={save} className="space-y-3">
        <div><Label>Nome</Label><Input required data-modal-invalid={String(!form.nome.trim())} value={form.nome} onChange={(event) => set("nome", event.target.value)} placeholder="Es. Abbonamento palestra" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Importo €</Label><Input required type="number" min="0.01" step="0.01" value={form.importo} onChange={(event) => set("importo", event.target.value)} /></div>
          <div><Label>Frequenza</Label><Select value={form.frequenza} onChange={(event) => set("frequenza", event.target.value)}>{FREQUENCIES.map((frequency) => <option key={frequency.value} value={frequency.value}>{frequency.label}</option>)}</Select></div>
        </div>
        <div><Label>Prossima scadenza</Label><Input required type="date" value={form.prossimaData} onChange={(event) => set("prossimaData", event.target.value)} /></div>
        <div>
          <Label>Rate rimanenti (facoltativo)</Label>
          <Input type="number" min={entry.rateRimanenti === 0 ? "0" : "1"} step="1" value={form.rateRimanenti} onChange={(event) => set("rateRimanenti", event.target.value)} placeholder="Es. 24 · lascia vuoto per sempre" />
          <p className="text-[11px] text-slate-500 mt-1">Il conteggio diminuisce a ogni pagamento; alla fine il finanziamento viene completato.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Categoria</Label><Select value={form.categoria} onChange={(event) => setForm((current) => ({ ...current, categoria: event.target.value, sottocategoria: "" }))}><option value="">Nessuna</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.nome}</option>)}</Select></div>
          <div><Label>Conto</Label><Select required value={form.conto} onChange={(event) => set("conto", event.target.value)}><option value="">Seleziona</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.nome}</option>)}</Select></div>
        </div>
        {selectedCategory?.sottocategorie?.length > 0 && (
          <div>
            <Label>Sottocategoria</Label>
            <Select value={form.sottocategoria} onChange={(event) => set("sottocategoria", event.target.value)}>
              <option value="">Nessuna</option>
              {selectedCategory.sottocategorie.map((subcategory) => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
            </Select>
          </div>
        )}
        {hasLogoDev && (
          <div className="min-w-0">
            <CompanyAutocomplete
              value={form.compagnia}
              onChange={(value) => set("compagnia", value)}
              existingCompanies={existingCompanies}
              categoryIcon={selectedCategory?.icona || "•"}
            />
          </div>
        )}
        {!accounts.length && <p className="text-xs text-amber-300">Crea prima un conto per poter registrare il pagamento nei movimenti.</p>}
        <div className="modal-actions flex justify-end gap-2 pt-2">
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit" disabled={!accounts.length}>Salva</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
