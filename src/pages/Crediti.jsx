import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ChevronDown, CircleCheck, Mail, Plus } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { Chip } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { StatGroup } from "../components/ui/StatGroup";
import { Spinner } from "../components/ui/Spinner";
import { beginGoogleMailConnection } from "../services/googleMailAuth";
import { mailService } from "../services/mail";
import { creditPersonKey } from "../utils/contacts";
import { eur, fmtDate, uid } from "../utils/helpers";
import { cents, usableExpense } from "../utils/finance";
import { CreditModal } from "./crediti/CreditModal";
import { CollectionModal, BulkCollectionModal } from "./crediti/CollectionModal";

// crediti mostrati per persona prima di "Mostra tutti"
const CREDITI_IN_VISTA = 3;
const amountLabel = (amount) => Number(amount).toLocaleString("it-IT", { maximumFractionDigits: 2 });

function refreshCreditTag(data, movementId) {
  const movement = data.transactions.find((transaction) => transaction.id === movementId);
  if (!movement) return;
  const outstanding = data.credits
    .filter((credit) => credit.movimentoId === movementId)
    .reduce((sum, credit) => sum + Math.max(0, credit.importo - credit.riscosso), 0);
  movement.tags = (movement.tags || []).filter((tag) => !tag.startsWith("Da prendere "));
  if (outstanding > 0) movement.tags.push(`Da prendere ${amountLabel(outstanding)} euro`);
}

export function Crediti({ data, update, notify, setConfirmDlg, user, sendDebtReminderBatch, openSettings }) {
  const contacts = data.contacts || [];
  const [editing, setEditing] = useState(null);
  const [collecting, setCollecting] = useState(null);
  const [bulkCollecting, setBulkCollecting] = useState(null);
  const [sendingReminderKey, setSendingReminderKey] = useState(null);
  const [mailSettingsState, setMailSettingsState] = useState({ userId: null, status: null, error: null });
  const [gmailReconnectNeeded, setGmailReconnectNeeded] = useState(false);
  const [reconnectingGoogle, setReconnectingGoogle] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archivedLimit, setArchivedLimit] = useState(12);
  const [expandedPeople, setExpandedPeople] = useState({});
  const userId = user?.id;
  const mailSettingsLoading = Boolean(userId && mailSettingsState.userId !== userId);
  const mailStatus = mailSettingsState.userId === userId ? mailSettingsState.status : null;
  const gmailStatus = mailStatus?.gmail?.status;
  const mailReady = gmailStatus === "connected";
  const mailSettingsError = mailSettingsState.userId === userId ? mailSettingsState.error : null;

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    mailService.getSettings()
      .then((status) => {
        if (active) setMailSettingsState({ userId, status, error: null });
      })
      .catch((error) => {
        if (active) setMailSettingsState({ userId, status: null, error: error.message || "Impossibile verificare il metodo email." });
      });
    return () => { active = false; };
  }, [userId]);

  const expenses = useMemo(
    () => (data.transactions || []).filter((transaction) => transaction.tipo === "spesa" && !transaction.deletedAt),
    [data.transactions]
  );
  const credits = useMemo(
    () => [...(data.credits || [])].sort((a, b) => (a.scadenza || "9999-12-31").localeCompare(b.scadenza || "9999-12-31")),
    [data.credits]
  );
  const initial = (name) => (
    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-field-muted font-display text-ink">
      {String(name || "?").trim().slice(0, 1).toUpperCase()}
    </span>
  );
  const archivedCredits = credits.filter((credit) => credit.importo <= credit.riscosso);
  const personSummaries = useMemo(() => {
    const byPerson = new Map();
    credits.forEach((credit) => {
      const remaining = Math.max(0, credit.importo - credit.riscosso);
      if (!remaining) return;
      const name = credit.persona.trim().replace(/\s+/g, " ");
      const email = String(credit.email || "").trim();
      const key = creditPersonKey(name, email);
      const summary = byPerson.get(key) || { key, name, email, amount: 0, count: 0, credits: [], creditIds: [] };
      summary.amount += remaining;
      summary.count += 1;
      summary.credits.push(credit);
      summary.creditIds.push(credit.id);
      byPerson.set(key, summary);
    });
    return [...byPerson.values()].sort((a, b) => (
      b.amount - a.amount
      || a.name.localeCompare(b.name, "it-IT")
      || a.email.localeCompare(b.email, "it-IT")
    ));
  }, [credits]);
  const outstanding = credits.reduce((sum, credit) => sum + Math.max(0, credit.importo - credit.riscosso), 0);
  const collected = credits.reduce((sum, credit) => sum + credit.riscosso, 0);
  const hasReminderIban = (data.accounts || []).some((account) => account.iban?.trim());

  const deleteCredit = (credit) => setConfirmDlg({
    title: "Eliminare il credito?",
    ok: "Elimina credito",
    msg: `Il credito di ${credit.persona} viene eliminato.`,
    onOk: () => {
      update((d) => {
        d.credits = d.credits.filter((entry) => entry.id !== credit.id);
        if (credit.movimentoId) refreshCreditTag(d, credit.movimentoId);
        return d;
      });
      setEditing(null);
      notify("Credito eliminato");
    },
  });

  const recordCollection = (credit, form) => {
    const linkedTransaction = credit.movimentoId
      ? data.transactions.find((transaction) => transaction.id === credit.movimentoId)
      : null;
    if (credit.movimentoId && !usableExpense(linkedTransaction)) {
      notify("Il movimento collegato non è disponibile: modifica il credito prima di registrare il rimborso", { error: true });
      return;
    }
    update((d) => {
      const current = d.credits.find((entry) => entry.id === credit.id);
      if (!current) return d;
      const amount = Number(form.importo);
      current.riscosso = cents(current.riscosso + amount);
      if (current.movimentoId) {
        const transaction = d.transactions.find((item) => item.id === current.movimentoId);
        const appliedToExpense = Math.min(amount, transaction?.importo || 0);
        if (transaction && appliedToExpense > 0) {
          transaction.importo = Math.max(0, cents(transaction.importo - appliedToExpense));
          if (transaction.importo === 0) transaction.deletedAt = new Date().toISOString();
        }
        refreshCreditTag(d, current.movimentoId);
        if (amount > appliedToExpense) {
          let category = d.categories.find((item) => item.nome.trim().toLocaleLowerCase("it-IT") === "arrotondamento credito");
          if (!category) {
            category = {
              id: uid(),
              nome: "Arrotondamento Credito",
              gruppo: "Entrate",
              icona: "↗️",
              colore: "#34D399",
              sottocategorie: [],
              ordine: Math.max(-1, ...d.categories.map((item) => item.ordine ?? -1)) + 1,
            };
            d.categories.push(category);
          }
          d.transactions.unshift({
            id: uid(),
            tipo: "entrata",
            importo: cents(amount - appliedToExpense),
            data: form.data,
            categoria: category.id,
            conto: form.conto || linkedTransaction.conto || d.accounts[0]?.id || "",
            metodo: "Bonifico",
            note: `Arrotondamento Credito · ${current.persona}`,
            tags: [],
          });
          d.transactions.sort((a, b) => b.data.localeCompare(a.data));
        }
      } else {
        d.transactions.unshift({
          id: uid(),
          tipo: "entrata",
          importo: amount,
          data: form.data,
          categoria: null,
          conto: form.conto,
          metodo: "Bonifico",
          note: `Rimborso da ${current.persona}${current.descrizione ? `: ${current.descrizione}` : ""}`,
          tags: ["credito"],
        });
        d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      }
      return d;
    });
    notify(credit.movimentoId ? "Rimborso scalato dal movimento collegato" : "Rimborso registrato nei movimenti");
    setCollecting(null);
  };

  const recordBulkCollection = (person, form) => {
    const creditsToCollect = person.creditIds.map((id) => data.credits.find((credit) => credit.id === id));
    if (creditsToCollect.some((credit) => !credit || credit.importo <= credit.riscosso)) {
      notify("Uno dei crediti non è più aperto. Aggiorna il riepilogo e riprova.", { error: true });
      return;
    }

    const remainingByMovement = new Map();
    for (const credit of creditsToCollect) {
      if (!credit.movimentoId) continue;
      const movement = data.transactions.find((transaction) => transaction.id === credit.movimentoId && usableExpense(transaction));
      if (!movement) {
        notify("Un movimento collegato non è disponibile. Nessun rimborso è stato registrato.", { error: true });
        return;
      }
      const amount = Math.max(0, credit.importo - credit.riscosso);
      remainingByMovement.set(credit.movimentoId, (remainingByMovement.get(credit.movimentoId) || 0) + amount);
    }

    for (const [movementId, remaining] of remainingByMovement) {
      const movement = data.transactions.find((transaction) => transaction.id === movementId);
      if (remaining > Number(movement?.importo || 0) + 0.000001) {
        notify("Il residuo dei crediti supera il movimento collegato. Nessun rimborso è stato registrato.", { error: true });
        return;
      }
    }

    if (!form.data || (creditsToCollect.some((credit) => !credit.movimentoId) && !form.conto)) {
      notify("Seleziona la data e il conto per registrare i rimborsi.", { error: true });
      return;
    }

    update((draft) => {
      creditsToCollect.forEach((credit) => {
        const current = draft.credits.find((entry) => entry.id === credit.id);
        const amount = Math.max(0, cents(current.importo - current.riscosso));
        current.riscosso = cents(current.riscosso + amount);
        if (current.movimentoId) {
          const transaction = draft.transactions.find((entry) => entry.id === current.movimentoId);
          transaction.importo = Math.max(0, cents(transaction.importo - amount));
          if (transaction.importo === 0) transaction.deletedAt = new Date().toISOString();
          refreshCreditTag(draft, current.movimentoId);
        } else {
          draft.transactions.unshift({
            id: uid(),
            tipo: "entrata",
            importo: amount,
            data: form.data,
            categoria: null,
            conto: form.conto,
            metodo: "Bonifico",
            note: `Rimborso da ${current.persona}${current.descrizione ? `: ${current.descrizione}` : ""}`,
            tags: ["credito"],
          });
        }
      });
      draft.transactions.sort((a, b) => b.data.localeCompare(a.data));
      return draft;
    });
    notify(`Rimborsi registrati per ${creditsToCollect.length} crediti`);
    setBulkCollecting(null);
  };

  const sendPersonReminder = async (person) => {
    if (!user?.id) {
      notify("I promemoria sono disponibili con un account", { error: true });
      return;
    }
    if (sendingReminderKey || !sendDebtReminderBatch) return;

    setSendingReminderKey(person.key);
    try {
      const requestId = crypto.randomUUID();
      const result = await sendDebtReminderBatch(person.creditIds, requestId);
      const historyId = result.historyId || requestId;
      const creditIds = new Set(person.creditIds);
      update((d) => {
        d.credits.forEach((current) => {
          if (!creditIds.has(current.id)) return;
          if (!Array.isArray(current.remindersSent)) current.remindersSent = [];
          if (current.remindersSent.some((entry) => entry.id === historyId)) return;
          current.remindersSent.push({
            id: historyId,
            sentAt: result.sentAt,
            provider: result.providerUsed,
            recipient: result.recipient || person.email,
            messageId: result.messageId || null,
            batch: true,
          });
        });
        return d;
      });
      setGmailReconnectNeeded(false);
      notify("Riepilogo promemoria inviato da Gmail");
    } catch (error) {
      if (error.code === "GMAIL_TOKEN_EXPIRED") {
        setGmailReconnectNeeded(true);
        setMailSettingsState((current) => current.status
          ? {
              ...current,
              status: {
                ...current.status,
                gmail: { ...current.status.gmail, status: "expired" },
              },
            }
          : current);
        notify("Accesso Gmail scaduto. Ricollega l’account dalle impostazioni.", { error: true });
      } else if (error.code === "NO_EMAIL_PROVIDER") {
        notify("Collega Google nelle Impostazioni per inviare i promemoria.", { error: true });
        openSettings?.();
      } else {
        notify(error.message || "Invio del promemoria non riuscito", { error: true });
      }
    } finally {
      setSendingReminderKey(null);
    }
  };

  const reconnectGoogle = async () => {
    if (!user || reconnectingGoogle) return;
    setReconnectingGoogle(true);
    try {
      await beginGoogleMailConnection(user);
    } catch (error) {
      notify(error.message || "Ricollegamento Google non riuscito", { error: true });
      setReconnectingGoogle(false);
    }
  };

  // con `riga` il credito sta dentro la scheda della persona, che ne dice già nome ed email
  const renderCreditCards = (entries, riga, unico) => entries.map((credit) => {
    const Box = riga ? "div" : Card;
    const remaining = Math.max(0, credit.importo - credit.riscosso);
    const excessReceived = Math.max(0, credit.riscosso - credit.importo);
    const paid = remaining === 0;
    const reminderHistory = Array.isArray(credit.remindersSent)
      ? [...credit.remindersSent].sort((a, b) => String(b.sentAt || "").localeCompare(String(a.sentAt || "")))
      : [];
    return (
      <Box key={credit.id} className={riga ? "mt-4 border-t border-line pt-3" : "p-4"}>
        {riga ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h4 className="min-w-0 truncate text-sm font-semibold text-ink">{credit.descrizione || "Credito personale"}</h4>
              {/* con un credito solo l'importo è già quello in testa */}
              {!unico && <p className="shrink-0 text-sm tabular-nums text-ink">{eur(remaining)}</p>}
            </div>
            {credit.riscosso > 0 && <p className="text-xs tabular-nums text-muted">Ricevuti {eur(credit.riscosso)} di {eur(credit.importo)}</p>}
          </>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {initial(credit.persona)}
              <div className="min-w-0">
                <h3 className="truncate text-body font-semibold text-ink">{credit.persona}</h3>
                <p className="truncate text-sm text-muted">{credit.descrizione || "Credito personale"}</p>
              </div>
            </div>
            <Chip tone={paid ? "up" : "muted"}>{paid ? "Saldato" : "Aperto"}</Chip>
          </div>
        )}
        {!riga && <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{excessReceived > 0 ? "Eccedenza ricevuta" : "Da ricevere"}</p>
            <p className={`font-display text-2xl tabular-nums ${paid ? "text-up" : "text-ink"}`}>{eur(excessReceived || remaining)}</p>
          </div>
          <p className="text-right text-xs text-muted">Totale {eur(credit.importo)}<br />Ricevuto {eur(credit.riscosso)}</p>
        </div>}
        {credit.scadenza && <p className="text-xs text-muted mt-4">Scadenza {fmtDate(credit.scadenza)}</p>}
        {credit.movimentoId && (
          <p className="mt-2 truncate text-xs text-muted">
            Spesa collegata: {data.transactions.find((transaction) => transaction.id === credit.movimentoId)?.note || "Spesa collegata"}
          </p>
        )}
        {!riga && credit.email && <p className="text-xs text-muted mt-2 truncate">{credit.email}</p>}
        {reminderHistory.length > 0 && (
          <div className="mt-4 rounded-xl border border-line bg-raised p-3">
            <p className="mb-2 text-xs text-muted">
              Promemoria inviati: {reminderHistory.length}
            </p>
            <ul className="space-y-1">
              {reminderHistory.slice(0, 4).map((entry, historyIndex) => (
                <li key={entry.id || `${entry.sentAt}-${historyIndex}`} className="break-words text-xs text-muted">
                  {entry.sentAt ? new Date(entry.sentAt).toLocaleString("it-IT") : "Data non disponibile"}
                  {" · "}
                  {entry.provider === "gmail" ? "Gmail" : "Altro"}
                  {entry.recipient ? ` · ${entry.recipient}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          {(!paid || credit.movimentoId) && (!credit.movimentoId || data.transactions.some((transaction) => transaction.id === credit.movimentoId && usableExpense(transaction))) && (
            <BtnPrimary onClick={() => setCollecting(credit)}>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />Registra rimborso
            </BtnPrimary>
          )}
          {!paid && credit.movimentoId && !data.transactions.some((transaction) => transaction.id === credit.movimentoId && usableExpense(transaction)) && (
            <span className="text-xs text-down px-2 py-2">Movimento non disponibile</span>
          )}
          {paid && <span className="text-xs text-up px-2 py-2"><CircleCheck className="w-4 h-4 inline mr-1" />Credito saldato</span>}
          <BtnGhost onClick={() => setEditing(credit)}>Modifica</BtnGhost>
        </div>
      </Box>
    );
  });

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <PageHeader title="Crediti" primary={<BtnPrimary onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo credito</BtnPrimary>} />
      {(gmailReconnectNeeded || gmailStatus === "expired") && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs text-warn">
          <span>Il token Gmail è scaduto. Ricollega Google per continuare a inviare i promemoria.</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reconnectGoogle} disabled={reconnectingGoogle} className="rounded-full border border-warn/40 px-3 py-2 font-medium hover:bg-warn/10 disabled:opacity-50">
              {reconnectingGoogle ? "Ricollegamento…" : "Ricollega account Google"}
            </button>
            <button type="button" onClick={openSettings} className="rounded-full border border-line px-3 py-2 text-ink hover:bg-field-muted">
              Impostazioni email
            </button>
          </div>
        </div>
      )}
      <div className="mb-6">
        <StatGroup
          className="grid-cols-1 min-[360px]:grid-cols-2"
          items={[
            { label: "Ancora da ricevere", value: eur(outstanding), tone: "text-warn" },
            { label: "Già ricevuti", value: eur(collected), tone: "text-up" },
          ]}
        />
      </div>
      <section className="mb-6" aria-label="Riepilogo crediti per persona">
        <h2 className="mb-4 font-display text-lg text-ink">Da ricevere, per persona</h2>
        {personSummaries.length ? (
          <div className="grid grid-cols-1 items-start sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {personSummaries.map((person) => (
              <Card key={person.key} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-[9rem] flex-1 items-center gap-2">
                    {initial(person.name)}
                    <div className="min-w-0">
                      <h3 className="truncate text-body font-semibold text-ink">{person.name}</h3>
                      <p className="truncate text-xs text-muted">{person.email || "Email non indicata"}</p>
                    </div>
                  </div>
                  <p className="max-w-full break-all font-display text-lg tabular-nums text-ink">{eur(person.amount)}</p>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {person.count > 1 && (
                    <BtnGhost
                      type="button"
                      onClick={() => setBulkCollecting(person)}
                     
                    >
                      Registra tutti come rimborsati
                    </BtnGhost>
                  )}
                  {person.email && (
                    !user ? (
                      <span className="text-xs text-muted">Il promemoria è disponibile con un account.</span>
                    ) : !hasReminderIban ? (
                      <span className="text-xs text-muted">Aggiungi un IBAN ai conti per preparare l’email</span>
                    ) : mailSettingsLoading ? (
                      <BtnGhost type="button" disabled><Spinner />Verifica metodo email…</BtnGhost>
                    ) : mailReady ? (
                      <BtnGhost
                        type="button"
                        onClick={() => sendPersonReminder(person)}
                        disabled={Boolean(sendingReminderKey)}
                        aria-busy={sendingReminderKey === person.key}
                      >
                        {sendingReminderKey === person.key
                          ? <><Spinner />Invio riepilogo…</>
                          : <><Mail className="h-4 w-4" aria-hidden="true" />Invia promemoria</>}
                      </BtnGhost>
                    ) : (
                      <BtnGhost type="button" onClick={openSettings}>
                        {mailSettingsError ? "Verifica il collegamento a Gmail" : "Collega Gmail per inviare"}
                      </BtnGhost>
                    )
                  )}
                </div>
                {/* pochi in vista: dati tanti o sbagliati non devono allungare la pagina */}
                <div id={`crediti-${person.key}`} className={expandedPeople[person.key] ? "max-h-[28rem] overflow-y-auto overscroll-contain" : ""}>
                  {renderCreditCards(expandedPeople[person.key] ? person.credits : person.credits.slice(0, CREDITI_IN_VISTA), true, person.count === 1)}
                </div>
                {person.credits.length > CREDITI_IN_VISTA && (
                  <button
                    type="button"
                    aria-expanded={Boolean(expandedPeople[person.key])}
                    aria-controls={`crediti-${person.key}`}
                    onClick={() => setExpandedPeople((open) => ({ ...open, [person.key]: !open[person.key] }))}
                    className="mt-2 min-h-11 w-full rounded-full text-sm font-semibold text-accent-ink hover:underline"
                  >
                    {expandedPeople[person.key] ? "Mostra meno" : `Mostra tutti (${person.credits.length})`}
                  </button>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-4 text-sm text-muted">Non ci sono crediti aperti.</Card>
        )}
      </section>
      <section aria-label="Crediti archiviati">
        <button
          type="button"
          aria-expanded={archivedOpen}
          aria-controls="archived-credit-list"
          onClick={() => setArchivedOpen((open) => !open)}
          className="w-full flex items-center justify-between gap-3 rounded-xl p-3 -mx-3 text-left hover:bg-field-muted transition-colors"
        >
          <div>
            <h2 className="font-display text-lg text-ink">Crediti archiviati</h2>
          </div>
          <span className="flex items-center gap-2 shrink-0">
            <Chip>{archivedCredits.length}</Chip>
            <ChevronDown className={`w-4 h-4 text-muted transition-transform ${archivedOpen ? "rotate-180" : ""}`} />
          </span>
        </button>
        <div id="archived-credit-list" hidden={!archivedOpen} className="mt-4">
          {archivedCredits.length ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{renderCreditCards(archivedCredits.slice(0, archivedLimit))}</div>
              {archivedCredits.length > archivedLimit && (
                <BtnGhost type="button" onClick={() => setArchivedLimit((limit) => limit + 12)} className="mt-4 w-full">Mostra altri {Math.min(12, archivedCredits.length - archivedLimit)}</BtnGhost>
              )}
            </>
          ) : (
            <Card className="p-4 sm:p-6 text-sm text-muted">Non ci sono crediti archiviati.</Card>
          )}
        </div>
      </section>
      {editing && (
        <CreditModal
          key={editing.id || "new"}
          entry={editing}
          expenses={expenses}
          accounts={data.accounts}
          contacts={contacts}
          onClose={() => setEditing(null)}
          onDelete={() => deleteCredit(editing)}
          onSave={(creditsToSave) => {
            const creditsToSaveList = Array.isArray(creditsToSave) ? creditsToSave : [creditsToSave];
            const replacedIds = new Set(creditsToSaveList.map((credit) => credit.id));
            const previousCredit = data.credits.find((current) => current.id === creditsToSaveList[0].id);
            const movementId = creditsToSaveList[0].movimentoId;
            if (movementId) {
              const movement = data.transactions.find((transaction) => transaction.id === movementId && !transaction.deletedAt && transaction.tipo === "spesa");
              if (!movement) {
                notify("Seleziona una spesa disponibile da collegare", { error: true });
                return;
              }
              const linkedCredits = data.credits.filter((current) => current.movimentoId === movementId && !replacedIds.has(current.id));
              const amountAlreadyCredited = linkedCredits.reduce((sum, current) => sum + current.importo, 0);
              const alreadyReceived = linkedCredits.reduce((sum, current) => sum + current.riscosso, 0);
              const originalAmount = movement.importo + alreadyReceived + (previousCredit?.movimentoId === movementId ? previousCredit.riscosso : 0);
              const amountToCredit = creditsToSaveList.reduce((sum, credit) => sum + credit.importo, 0);
              if (amountAlreadyCredited + amountToCredit > originalAmount) {
                notify("L'importo dei crediti collegati supera la spesa registrata", { error: true });
                return;
              }
            }
            update((d) => {
              creditsToSaveList.forEach((credit) => {
                const index = d.credits.findIndex((current) => current.id === credit.id);
                const previous = index >= 0 ? d.credits[index] : null;
                if (index >= 0) d.credits[index] = credit;
                else d.credits.push(credit);
                if (previous?.movimentoId) refreshCreditTag(d, previous.movimentoId);
                if (credit.movimentoId) refreshCreditTag(d, credit.movimentoId);
              });
              return d;
            });
            notify(editing.id ? "Credito aggiornato" : creditsToSaveList.length === 1 ? "Credito creato" : `${creditsToSaveList.length} crediti creati`);
            setEditing(null);
          }}
        />
      )}
      {collecting && (
        <CollectionModal
          key={collecting.id}
          credit={collecting}
          accounts={data.accounts}
          onClose={() => setCollecting(null)}
          onSave={(form) => recordCollection(collecting, form)}
        />
      )}
      {bulkCollecting && (
        <BulkCollectionModal
          key={bulkCollecting.key}
          person={bulkCollecting}
          accounts={data.accounts}
          onClose={() => setBulkCollecting(null)}
          onSave={(form) => recordBulkCollection(bulkCollecting, form)}
        />
      )}
    </div>
  );
}
