import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Card } from "../components/ui/Card";
import { BtnDanger, BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { eur, uid } from "../utils/helpers";
import { activeAccounts, cents } from "../utils/finance";
import { Input, Label, Select } from "../components/ui/Forms";
import { EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Meter } from "../components/ui/Meter";
import Modal from "../components/ui/Modal";

export function Obiettivi({ data, balances, update, notify, setConfirmDlg }) {
  const [form, setForm] = useState(null); // null | { id?, nome, target, conto }
  // un conto misura un solo obiettivo: con due, lo stesso saldo conterebbe doppio
  const presi = new Set(data.goals.filter((g) => g.id !== form?.id).map((g) => g.conto));
  const imposta = (id, salvato) => update((d) => { const g = d.goals.find((x) => x.id === id); if (g) g.salvato = salvato; return d; });

  const muovi = (g, importo) => {
    const dopo = Math.max(0, cents(g.salvato + importo));
    imposta(g.id, dopo);
    notify(importo > 0 ? `Aggiunti ${eur(importo)} a ${g.nome}` : `Tolti ${eur(g.salvato - dopo)} da ${g.nome}`, { undo: () => imposta(g.id, g.salvato) });
  };

  const salva = (e) => {
    e.preventDefault();
    const nome = form.nome.trim();
    const target = Number(form.target);
    if (!nome || !(target > 0)) { notify("Servono un nome e un traguardo maggiore di zero", { error: true }); return; }
    update((d) => {
      const g = d.goals.find((x) => x.id === form.id);
      const conto = form.conto || null;
      if (g) Object.assign(g, { nome, target, conto });
      else d.goals.push({ id: uid(), nome, target, conto, salvato: 0, colore: "#5EEAD4" });
      return d;
    });
    notify(form.id ? "Obiettivo aggiornato" : "Obiettivo creato");
    setForm(null);
  };

  const elimina = () => setConfirmDlg({
    title: "Eliminare l'obiettivo?",
    ok: "Elimina obiettivo",
    msg: `"${form.nome}" e quanto hai messo da parte verranno cancellati.`,
    onOk: () => { update((d) => { d.goals = d.goals.filter((x) => x.id !== form.id); return d; }); setForm(null); notify("Obiettivo eliminato"); },
  });

  const nuovo = () => setForm({ nome: "", target: "", conto: "" });

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Obiettivi" primary={<BtnPrimary onClick={nuovo}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo obiettivo</BtnPrimary>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.goals.map((g) => <Obiettivo key={g.id} g={g} conto={data.accounts.find((a) => a.id === g.conto)} saldo={balances[g.conto]} onMuovi={muovi} onEdit={() => setForm({ id: g.id, nome: g.nome, target: String(g.target), conto: g.conto || "" })} notify={notify} />)}
        {!data.goals.length && (
          <Card className="p-4 text-center sm:col-span-full">
            <EmptyState text="Nessun obiettivo. Scegli un traguardo e metti da parte un po' alla volta." />
            <BtnGhost onClick={nuovo} className="mb-2">Crea il primo obiettivo</BtnGhost>
          </Card>
        )}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Modifica obiettivo" : "Nuovo obiettivo"}>
        {form && (
          <form onSubmit={salva} noValidate className="space-y-4">
            <div><Label>Nome</Label><Input required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Es. Viaggio in Giappone" /></div>
            <div><Label>Traguardo (€)</Label><Input required type="number" inputMode="decimal" min="0.01" step="0.01" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></div>
            <div>
              <Label>Conto collegato (facoltativo)</Label>
              <Select value={form.conto} onChange={(e) => setForm({ ...form, conto: e.target.value })}>
                <option value="">Nessuno: segno io quanto metto da parte</option>
                {activeAccounts(data.accounts, form.conto).filter((a) => !presi.has(a.id)).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </Select>
              <p className="mt-1 text-xs text-muted">{form.conto ? "L'obiettivo segue il saldo del conto." : "È un promemoria: non sposta denaro tra i conti."}</p>
            </div>
            <div className="modal-actions flex justify-end gap-2">
              {form.id && <BtnDanger type="button" onClick={elimina} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
              <BtnGhost type="button" onClick={() => setForm(null)}>Annulla</BtnGhost>
              <BtnPrimary type="submit">{form.id ? "Salva obiettivo" : "Crea obiettivo"}</BtnPrimary>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function Obiettivo({ g, conto, saldo, onMuovi, onEdit, notify }) {
  const [importo, setImporto] = useState("");
  const salvato = conto ? Math.max(0, cents(saldo || 0)) : g.salvato;
  const pct = Math.round(Math.min(100, (salvato / g.target) * 100));
  const muovi = (segno) => {
    if (!(Number(importo) > 0)) { notify("Scrivi un importo maggiore di zero", { error: true }); return; }
    onMuovi(g, segno * Number(importo));
    setImporto("");
  };
  return (
    <Card className="p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="min-w-0 text-body font-semibold text-ink">{g.nome}</h2>
        <button type="button" onClick={onEdit} aria-label={`Modifica ${g.nome}`} className="-mr-2 min-h-11 px-2 text-sm text-muted hover:text-ink">Modifica</button>
      </div>
      <Meter className="h-2" label={`${g.nome}: ${pct}%`} max={g.target} segments={[{ key: "salvato", value: salvato, color: g.colore }]} />
      <p className="mt-2 text-sm tabular-nums text-muted">{eur(salvato)} di {eur(g.target)} ({pct}%)</p>
      {conto ? <p className="mt-4 text-sm text-muted">Segue il saldo di {conto.nome}.</p> : <>
      <p className="mt-1 text-xs text-muted">Segnato a mano: i conti non cambiano.</p>
      <form onSubmit={(e) => { e.preventDefault(); muovi(1); }} noValidate className="mt-4 flex flex-wrap gap-2">
        <div className="min-w-32 flex-1"><Input type="number" inputMode="decimal" min="0.01" step="0.01" aria-label={`Importo per ${g.nome}`} placeholder="Importo €" value={importo} onChange={(e) => setImporto(e.target.value)} /></div>
        <BtnGhost type="button" onClick={() => muovi(-1)} disabled={!g.salvato}>Togli</BtnGhost>
        <BtnGhost type="submit">Aggiungi</BtnGhost>
      </form>
      </>}
    </Card>
  );
}
