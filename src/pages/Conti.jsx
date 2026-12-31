import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import { BtnDanger, BtnGhost, BtnModifica, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { CountEur, EmptyState } from "../components/ui/Typography";
import { eur, quanti, uid } from "../utils/helpers";
import { ACCOUNT_TYPES } from "../config/constants";
import { Input, Label, Select } from "../components/ui/Forms";
import Modal from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { StatGroup } from "../components/ui/StatGroup";
import { ColorPicker } from "../components/ui/SwatchPicker";
import { AccountIcon } from "../components/shared/AccountIcon";
import { cents } from "../utils/finance";
import { Dettagli } from "../components/ui/Dettagli";
import { ListRow } from "../components/ui/ListRow";

export function Conti({ data, balances, update, onTransfer, notify, setConfirmDlg, txsAll, openMovimenti }) {
  const [accModal, setAccModal] = useState(null); // null | {} | conto
  const usage = useMemo(() => {
    const m = {};
    (txsAll || []).forEach((t) => { if (t.conto) m[t.conto] = (m[t.conto] || 0) + 1; if (t.contoDest) m[t.contoDest] = (m[t.contoDest] || 0) + 1; });
    return m;
  }, [txsAll]);

  const deleteAcc = (a) => setConfirmDlg({
    title: "Eliminare il conto?",
    ok: "Elimina conto",
    msg: [
      usage[a.id] ? `"${a.nome}" è collegato a ${quanti(usage[a.id], "movimento, che resterà", "movimenti, che resteranno")} nello storico.` : `Il conto "${a.nome}" non si potrà recuperare.`,
      Math.abs(balances[a.id] || 0) >= 0.005 && `Il patrimonio ${balances[a.id] > 0 ? "scende" : "sale"} di ${eur(Math.abs(balances[a.id]))}.`,
    ].filter(Boolean).join(" "),
    onOk: () => { update((d) => { d.accounts = d.accounts.filter((x) => x.id !== a.id); return d; }); setAccModal(null); notify("Conto eliminato"); },
  });
  const totale = data.accounts.reduce((s, a) => s + (balances[a.id] || 0), 0);
  // un conto chiuso si archivia: sparisce dai menu, lo storico resta
  const archivia = (a, archiviato) => {
    const imposta = (valore) => update((d) => { const conto = d.accounts.find((x) => x.id === a.id); if (conto) { if (valore) conto.archiviato = true; else delete conto.archiviato; } return d; });
    imposta(archiviato);
    setAccModal(null);
    notify(archiviato ? `"${a.nome}" archiviato` : `"${a.nome}" di nuovo tra i conti`, { undo: () => imposta(!archiviato) });
  };
  const attivi = data.accounts.filter((a) => !a.archiviato);
  const archiviati = data.accounts.filter((a) => a.archiviato);

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Conti"
        secondary={<BtnGhost onClick={() => onTransfer()}><ArrowLeftRight className="h-4 w-4" aria-hidden="true" />Trasferisci</BtnGhost>}
        primary={<BtnPrimary onClick={() => setAccModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo conto</BtnPrimary>}
      />
      {data.accounts.length > 0 && (
        <div className="mb-4">
          <StatGroup className="grid-cols-1" items={[{ label: "Totale sui conti", value: eur(totale), tone: totale < 0 ? "text-down" : undefined }]} />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {attivi.map((a) => (
          <Card key={a.id} hover className="relative">
            <button type="button" onClick={() => openMovimenti({ fConto: a.id })} title="Vedi i movimenti del conto" className="flex h-full w-full flex-col rounded-2xl p-4 text-left sm:p-6">
              <span className="flex max-w-full items-center gap-2 pr-24">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: a.colore + "26" }}><AccountIcon type={a.tipo} color={a.colore} className="h-5 w-5" /></span>
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-body font-semibold leading-tight text-ink">{a.nome}</span>
                  <span className="block text-xs text-muted">{a.tipo}{usage[a.id] ? `, ${quanti(usage[a.id], "movimento", "movimenti")}` : ""}</span>
                </span>
              </span>
              <CountEur value={balances[a.id] || 0} cls={`mt-4 block font-display text-[1.75rem] tabular-nums ${balances[a.id] < 0 ? "text-down" : "text-ink"}`} />
              <span className="block text-xs text-muted">Saldo iniziale {eur(a.saldoIniziale)}</span>
              {a.iban && <span className="mt-1 block max-w-full truncate text-xs text-muted">IBAN {a.iban}</span>}
            </button>
            <BtnModifica nome={a.nome} onClick={() => setAccModal(a)} className="absolute right-2 top-3.5 sm:right-3 sm:top-5.5" />
          </Card>
        ))}
        {data.accounts.length === 0 && <EmptyState text='Nessun conto: creane uno con "Nuovo conto".' />}
      </div>
      {archiviati.length > 0 && (
        <Dettagli label={`Conti archiviati (${archiviati.length})`} className="mt-4">
          <Card className="divide-y divide-line px-4">
            {archiviati.map((a) => (
              <ListRow
                key={a.id}
                onClick={() => setAccModal(a)}
                lead={<AccountIcon type={a.tipo} color={a.colore} className="h-5 w-5" />}
                title={a.nome}
                meta={<span>{a.tipo}{usage[a.id] ? `, ${quanti(usage[a.id], "movimento", "movimenti")}` : ""}</span>}
                trailing={<span className="shrink-0 text-sm tabular-nums text-muted">{eur(balances[a.id] || 0)}</span>}
              />
            ))}
          </Card>
        </Dettagli>
      )}
      <AccountModal open={!!accModal} acc={accModal} onClose={() => setAccModal(null)} onDelete={() => deleteAcc(accModal)} update={update} notify={notify}
        saldo={balances[accModal?.id] || 0} onArchive={(valore) => archivia(accModal, valore)} onMovimenti={() => openMovimenti({ fConto: accModal.id })} onTransfer={() => {
          const saldo = balances[accModal.id];
          setAccModal(null);
          // un conto in rosso si chiude versandoci, non prelevando
          onTransfer({ importo: cents(Math.abs(saldo)), [saldo < 0 ? "contoDest" : "conto"]: accModal.id });
        }} />
    </div>
  );
};

function AccountModal({ open, acc, onClose, onDelete, update, notify, saldo, onArchive, onMovimenti, onTransfer }) {
  const isEdit = !!acc?.id;
  const [f, setF] = useState(null);

  // 2. Rendiamo l'aggiornamento asincrono con setTimeout
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        setF({ 
          nome: acc?.nome || "", 
          tipo: acc?.tipo || ACCOUNT_TYPES[0],
          colore: acc?.colore || "#8B9DF9", 
          saldoIniziale: acc?.saldoIniziale ?? "",
          iban: acc?.iban || "",
        });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [open, acc]);

  if (!open || !f) return null;

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const save = () => {
    if (!f.nome.trim()) return;
    update((d) => {
      if (isEdit) {
        const a = d.accounts.find((x) => x.id === acc.id);
        Object.assign(a, { nome: f.nome.trim(), tipo: f.tipo, colore: f.colore, saldoIniziale: Number(f.saldoIniziale) || 0, iban: f.iban.trim() });
      } else {
        d.accounts.push({ id: uid(), nome: f.nome.trim(), tipo: f.tipo, colore: f.colore, saldoIniziale: Number(f.saldoIniziale) || 0, iban: f.iban.trim() });
      }
      return d;
    });
    notify(isEdit ? "Conto aggiornato" : `Conto "${f.nome.trim()}" creato`);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? "Modifica conto" : "Nuovo conto"}>
      <div className="space-y-4">
        <div><Label>Nome</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Conto Intesa" /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Tipo</Label><Select value={f.tipo} onChange={(e) => set("tipo", e.target.value)}>{ACCOUNT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</Select></div>
          <div><Label>Saldo iniziale €</Label><Input type="number" inputMode="decimal" step="0.01" value={f.saldoIniziale} onChange={(e) => set("saldoIniziale", e.target.value)} placeholder="0,00" /></div>
        </div>
        <div><Label>IBAN (facoltativo)</Label><Input value={f.iban} onChange={(e) => set("iban", e.target.value.toUpperCase())} placeholder="IT00 0000 0000 0000 0000 0000 000" autoComplete="off" /></div>
        <div>
          <Label>Colore</Label>
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-raised p-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: f.colore + "26" }}><AccountIcon type={f.tipo} color={f.colore} className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block truncate text-body font-semibold text-ink">{f.nome.trim() || "Nome del conto"}</span>
              <span className="block text-xs text-muted">{f.tipo}</span>
            </span>
          </div>
          <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
        </div>
        {isEdit && <p className="text-xs text-muted leading-snug">Cambiando il saldo iniziale, saldo attuale e patrimonio si ricalcolano su tutto lo storico.</p>}
        {isEdit && (
          <div className="border-t border-line pt-4">
            {acc.archiviato ? (
              <div className="flex flex-wrap gap-2">
                <BtnGhost onClick={() => onArchive(false)}>Ripristina il conto</BtnGhost>
                <BtnGhost onClick={onMovimenti}>Vedi i movimenti</BtnGhost>
              </div>
            ) : Math.abs(saldo) < 0.005 ? (
              <>
                <BtnGhost onClick={() => onArchive(true)}>Archivia il conto</BtnGhost>
                <p className="mt-2 text-xs text-muted">Sparisce dai menu; movimenti e storico restano.</p>
              </>
            ) : (
              <p className="text-xs text-muted">Conto chiuso? Si archivia quando il saldo è zero. <button type="button" onClick={onTransfer} className="min-h-11 text-sm font-semibold text-accent-ink hover:underline">Trasferisci il saldo</button></p>
            )}
          </div>
        )}
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        {isEdit && onDelete && <BtnDanger onClick={onDelete} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={save}>{isEdit ? "Salva conto" : "Crea conto"}</BtnPrimary>
      </div>
    </Modal>
  );
};
