import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Plus } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { CountEur, EmptyState } from "../components/ui/Typography";
import { eur, uid } from "../utils/helpers";
import { ACCOUNT_ICON_BY_TYPE, ACCOUNT_TYPES } from "../config/constants";
import { Input, Label, Select } from "../components/ui/Forms";
import Modal from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { ColorPicker } from "../components/ui/SwatchPicker";
import { AccountIcon } from "../components/shared/AccountIcon";

export function Conti({ data, balances, update, onTransfer, notify, setConfirmDlg, txsAll }) {
  const [accModal, setAccModal] = useState(null); // null | {} | conto
  const usage = useMemo(() => {
    const m = {};
    (txsAll || []).forEach((t) => { if (t.conto) m[t.conto] = (m[t.conto] || 0) + 1; if (t.contoDest) m[t.contoDest] = (m[t.contoDest] || 0) + 1; });
    return m;
  }, [txsAll]);

  const deleteAcc = (a) => setConfirmDlg({
    msg: usage[a.id]
      ? `"${a.nome}" è collegato a ${usage[a.id]} movimenti: resteranno nello storico ma non conteranno più nel patrimonio. Eliminare il conto?`
      : `Eliminare il conto "${a.nome}"?`,
    onOk: () => { update((d) => { d.accounts = d.accounts.filter((x) => x.id !== a.id); return d; }); notify("Conto eliminato"); },
  });

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Conti"
        secondary={<BtnGhost onClick={onTransfer}><ArrowLeftRight className="h-4 w-4" aria-hidden="true" />Trasferisci</BtnGhost>}
        primary={<BtnPrimary onClick={() => setAccModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo</BtnPrimary>}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.accounts.map((a) => (
          <Card key={a.id} className="cursor-pointer p-4" hover>
            <div onClick={() => setAccModal(a)}>
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: a.colore + "26" }}><AccountIcon type={a.tipo} color={a.colore} className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold leading-tight text-ink">{a.nome}</h2>
                  <p className="text-xs text-muted">{a.tipo}{usage[a.id] ? `, ${usage[a.id]} movimenti` : ""}</p>
                </div>
              </div>
              <CountEur value={balances[a.id] || 0} cls="mt-3 block font-display text-[1.75rem] tabular-nums text-ink" />
              <p className="text-xs text-muted">Saldo iniziale {eur(a.saldoIniziale)}</p>
              {a.iban && <p className="mt-1 truncate text-xs text-muted">IBAN {a.iban}</p>}
            </div>
            <div className="-mb-2 -mr-2 flex justify-end">
              <button onClick={(e) => { e.stopPropagation(); setAccModal(a); }} className="min-h-11 min-w-11 px-3 text-sm text-muted hover:text-ink">Modifica</button>
              <button onClick={(e) => { e.stopPropagation(); deleteAcc(a); }} className="min-h-11 min-w-11 px-3 text-sm text-muted hover:text-down">Elimina</button>
            </div>
          </Card>
        ))}
        {data.accounts.length === 0 && <EmptyState text='Nessun conto: creane uno con "Nuovo".' />}
      </div>
      <AccountModal open={!!accModal} acc={accModal} onClose={() => setAccModal(null)} update={update} notify={notify} />
    </div>
  );
};

export function AccountModal({ open, acc, onClose, update, notify }) {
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
        // icona non si vede più, ma il campo esiste nel database
        d.accounts.push({ id: uid(), nome: f.nome.trim(), tipo: f.tipo, icona: ACCOUNT_ICON_BY_TYPE[f.tipo] || "💼", colore: f.colore, saldoIniziale: Number(f.saldoIniziale) || 0, iban: f.iban.trim() });
      }
      return d;
    });
    notify(isEdit ? "Conto aggiornato" : `Conto "${f.nome.trim()}" creato`);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? "Modifica conto" : "Nuovo conto"}>
      <div className="space-y-3">
        <div><Label>Nome</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Conto Intesa" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Tipo</Label><Select value={f.tipo} onChange={(e) => set("tipo", e.target.value)}>{ACCOUNT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</Select></div>
          <div><Label>Saldo iniziale €</Label><Input type="number" inputMode="decimal" step="0.01" value={f.saldoIniziale} onChange={(e) => set("saldoIniziale", e.target.value)} placeholder="0,00" /></div>
        </div>
        <div><Label>IBAN (facoltativo)</Label><Input value={f.iban} onChange={(e) => set("iban", e.target.value.toUpperCase())} placeholder="IT00 0000 0000 0000 0000 0000 000" autoComplete="off" /></div>
        <div>
          <Label>Colore</Label>
          <div className="mb-3 flex items-center gap-3 rounded-[10px] border border-line bg-raised p-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: f.colore + "26" }}><AccountIcon type={f.tipo} color={f.colore} className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-ink">{f.nome.trim() || "Nome del conto"}</span>
              <span className="block text-xs text-muted">{f.tipo}</span>
            </span>
          </div>
          <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
        </div>
        {isEdit && <p className="text-xs text-muted leading-snug">Cambiando il saldo iniziale, saldo attuale e patrimonio si ricalcolano su tutto lo storico.</p>}
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={save}>{isEdit ? "Salva modifiche" : "Crea conto"}</BtnPrimary>
      </div>
    </Modal>
  );
};
