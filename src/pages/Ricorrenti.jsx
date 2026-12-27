import { useMemo, useState } from "react";
import { Check, Pause, Play, Plus, Trash2 } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { Input, Label, Select } from "../components/ui/Forms";
import { PageHeader } from "../components/ui/PageHeader";
import { StatGroup } from "../components/ui/StatGroup";
import Modal from "../components/ui/Modal";
import { CompanyAutocomplete } from "../components/shared/CompanyAutocomplete";
import { eur, fmtDate, todayISO, uid } from "../utils/helpers";
import { nextOccurrence } from "../utils/finance";
import { hasLogoDevKey } from "../utils/logoDev";

const FREQUENCIES = [
  { value: "weekly", label: "Ogni settimana" },
  { value: "every28Days", label: "Ogni 28 giorni" },
  { value: "monthly", label: "Ogni mese" },
  { value: "quarterly", label: "Ogni 3 mesi" },
  { value: "yearly", label: "Ogni anno" },
];

function finalOccurrence(date, frequency, remainingRates, day) {
  let finalDate = date;
  for (let rate = 1; rate < remainingRates; rate += 1) {
    finalDate = nextOccurrence(finalDate, frequency, day);
  }
  return finalDate;
}

export function Ricorrenti({ data, update, notify, setConfirmDlg }) {
  const [editing, setEditing] = useState(null);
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
    if (!data.accounts.some((account) => account.id === item.conto)) {
      notify("Il conto di questo pagamento non esiste più: scegline un altro");
      setEditing(item);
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
        conto: current.conto,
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
        // per i pagamenti creati prima di questo campo vale il giorno attuale
        current.giorno ||= Number(current.prossimaData.slice(8, 10));
        current.prossimaData = nextOccurrence(current.prossimaData, current.frequenza, current.giorno);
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
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Ricorrenti">
        <BtnPrimary onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo</BtnPrimary>
      </PageHeader>
      <div className="mb-5">
        <StatGroup className="grid-cols-1" items={[{ label: "Impegno mensile stimato", value: eur(monthlyTotal) }]} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const overdue = item.attivo && item.prossimaData < todayISO();
          const completed = item.rateRimanenti === 0;
          const hasRates = Number.isInteger(item.rateRimanenti) && item.rateRimanenti > 0;
          return (
            <Card key={item.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold text-ink">{item.nome}</h2>
                  <p className="mt-0.5 text-sm text-muted">
                    {FREQUENCIES.find((frequency) => frequency.value === item.frequenza)?.label || "Ogni mese"}
                    {", "}{data.accounts.find((account) => account.id === item.conto)?.nome || "conto non disponibile"}
                  </p>
                </div>
                <p className="shrink-0 font-display text-lg tabular-nums text-ink">{eur(item.importo)}</p>
              </div>
              <div className="mt-auto pt-3 text-sm">
                <p className={overdue ? "text-down" : "text-ink"}>
                  {item.attivo ? `${overdue ? "Scaduto il " : "Prossimo il "}${fmtDate(item.prossimaData)}` : completed ? "Finanziamento completato" : "In pausa"}
                </p>
                {hasRates && (
                  <p className="mt-0.5 text-xs text-muted">
                    {item.rateRimanenti} {item.rateRimanenti === 1 ? "rata rimanente" : "rate rimanenti"} ({eur(item.importo * item.rateRimanenti)}), fino al {fmtDate(finalOccurrence(item.prossimaData, item.frequenza, item.rateRimanenti, item.giorno))}
                  </p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                {item.attivo && (
                  <BtnPrimary onClick={() => recordPayment(item)}><Check className="h-4 w-4" aria-hidden="true" />Segna pagato</BtnPrimary>
                )}
                <BtnGhost onClick={() => setEditing(item)}>Modifica</BtnGhost>
                <div className="ml-auto flex items-center">
                  {!completed && (
                    <button type="button" onClick={() => toggleActive(item)} aria-label={item.attivo ? `Metti in pausa ${item.nome}` : `Riattiva ${item.nome}`} title={item.attivo ? "Metti in pausa" : "Riattiva"} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink">
                      {item.attivo ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  )}
                  <button type="button" onClick={() => deleteItem(item)} aria-label={`Elimina ${item.nome}`} title="Elimina" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-down/10 hover:text-down">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
        {!items.length && (
          <Card className="p-6 text-center sm:col-span-2 xl:col-span-3">
            <p className="text-[15px] text-ink">Nessun pagamento ricorrente</p>
            <p className="mt-1 text-sm text-muted">Aggiungi abbonamenti, bollette o altre spese periodiche.</p>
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
    conto: entry?.conto ? (accounts.some((account) => account.id === entry.conto) ? entry.conto : "") : accounts[0]?.id || "",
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
      // il giorno di scadenza cambia solo se si cambia la data
      giorno: (form.prossimaData === entry.prossimaData && entry.giorno) || Number(form.prossimaData.slice(8, 10)),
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
          <p className="text-xs text-muted mt-1">Il conteggio diminuisce a ogni pagamento; alla fine il finanziamento viene completato.</p>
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
        {!accounts.length && <p className="text-xs text-warn">Crea prima un conto per poter registrare il pagamento nei movimenti.</p>}
        <div className="modal-actions flex justify-end gap-2 pt-2">
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit" disabled={!accounts.length}>Salva</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
