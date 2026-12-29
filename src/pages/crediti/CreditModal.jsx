import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { BtnDanger, BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { Segmented } from "../../components/ui/Segmented";
import { contactFullName } from "../../utils/contacts";
import { eur, fmtDate, uid } from "../../utils/helpers";
import { matchesQuery } from "../../utils/finance";

function calculateAmountSplit(total, people) {
  const totalCents = Math.round((Number(total) || 0) * 100);
  const amounts = people.map((person) => person.manualAmount ? Math.round((Number(person.importo) || 0) * 100) : 0);
  const automaticIndexes = people.reduce((indexes, person, index) => {
    if (!person.manualAmount) indexes.push(index);
    return indexes;
  }, []);
  const manualTotal = amounts.reduce((sum, amount) => sum + amount, 0);
  const remainingCents = totalCents - manualTotal;
  if (automaticIndexes.length && remainingCents >= 0) {
    const baseCents = Math.floor(remainingCents / automaticIndexes.length);
    const extraCents = remainingCents % automaticIndexes.length;
    automaticIndexes.forEach((index, order) => {
      amounts[index] = baseCents + (order < extraCents ? 1 : 0);
    });
  }
  return {
    amounts: amounts.map((amount) => amount / 100),
    automaticCount: automaticIndexes.length,
    unallocatedCents: totalCents - amounts.reduce((sum, amount) => sum + amount, 0),
    remainingCents,
  };
}

export function CreditModal({ entry, expenses, accounts, contacts, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(() => ({
    descrizione: entry?.descrizione || "",
    scadenza: entry?.scadenza || "",
    note: entry?.note || "",
    movimentoId: entry?.movimentoId || "",
    contoRimborso: entry?.contoRimborso || accounts.find((account) => account.iban?.trim())?.id || "",
  }));
  const [people, setPeople] = useState(() => [{
    persona: entry?.persona || "",
    importo: entry?.importo ?? "",
    email: entry?.email || "",
    contattoId: entry?.contattoId || "",
  }]);
  const [amountMode, setAmountMode] = useState("individual");
  const [totalAmount, setTotalAmount] = useState("");
  const [cerca, setCerca] = useState("");
  if (!entry) return null;
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const collegata = expenses.find((transaction) => transaction.id === form.movimentoId);
  // le spese arrivano dalla più recente
  const trovate = expenses.filter((t) => !cerca.trim() || matchesQuery(t, t.note || "", cerca)).slice(0, cerca.trim() ? 6 : 3);
  const split = calculateAmountSplit(totalAmount, people);
  const setAmountModeAndValues = (mode) => {
    if (mode === "equal") {
      const currentTotal = people.reduce((sum, person) => sum + Math.max(0, Math.round((Number(person.importo) || 0) * 100)), 0);
      setTotalAmount(currentTotal ? (currentTotal / 100).toFixed(2) : "");
      setPeople((current) => current.map((person) => ({ ...person, manualAmount: false })));
    } else {
      setPeople((current) => current.map((person, index) => ({
        ...person,
        importo: split.amounts[index].toFixed(2),
        manualAmount: false,
      })));
    }
    setAmountMode(mode);
  };
  const setPerson = (index, key, value) => setPeople((current) => current.map((person, personIndex) => (
    personIndex === index
      ? {
        ...person,
        [key]: value,
        ...(["persona", "email"].includes(key) ? { contattoId: null } : {}),
        ...(key === "importo" && amountMode === "equal" ? { manualAmount: true } : {}),
      }
      : person
  )));
  const selectContact = (index, contactId) => {
    const contact = contacts.find((entry) => entry.id === contactId);
    setPeople((current) => current.map((person, personIndex) => {
      if (personIndex !== index) return person;
      if (!contact) return { ...person, contattoId: null };
      return {
        ...person,
        contattoId: contact.id,
        persona: contactFullName(contact),
        email: contact.email || "",
      };
    }));
  };
  const availableContacts = [...contacts].sort((a, b) => (
    contactFullName(a).localeCompare(contactFullName(b), "it-IT")
  ));
  const maxPersonAmount = (index) => {
    const totalCents = Math.round((Number(totalAmount) || 0) * 100);
    const otherManualCents = people.reduce((sum, person, personIndex) => (
      personIndex !== index && person.manualAmount
        ? sum + Math.round((Number(person.importo) || 0) * 100)
        : sum
    ), 0);
    const otherAutomaticCount = people.filter((person, personIndex) => personIndex !== index && !person.manualAmount).length;
    return Math.max(1, totalCents - otherManualCents - otherAutomaticCount) / 100;
  };
  const resetPersonAmount = (index) => setPeople((current) => current.map((person, personIndex) => (
    personIndex === index ? { ...person, manualAmount: false } : person
  )));
  const splitIsInvalid = !entry.id && amountMode === "equal" && (
    split.unallocatedCents !== 0 ||
    split.amounts.some((amount) => amount < 0.01) ||
    (split.automaticCount > 0 && split.remainingCents < split.automaticCount)
  );
  const save = (event) => {
    event.preventDefault();
    const credits = people.map((person, index) => ({
      ...entry,
      id: entry.id || uid(),
      reminderSchedule: entry.reminderSchedule ?? null,
      ...form,
      persona: person.persona.trim(),
      descrizione: form.descrizione.trim(),
      importo: !entry.id && amountMode === "equal" ? split.amounts[index] : Number(person.importo),
      riscosso: entry?.riscosso ?? 0,
      note: form.note.trim(),
      movimentoId: form.movimentoId || null,
      email: person.email.trim(),
      contattoId: person.contattoId || null,
      contoRimborso: form.contoRimborso || null,
    }));
    if (!credits.every((credit) => credit.persona && credit.importo > 0)) return;
    if (splitIsInvalid) return;
    onSave(credits);
  };
  return (
    <Modal open onClose={onClose} title={entry.id ? "Modifica credito" : "Nuovi crediti"}>
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-4">
          <div>
            <Label>Persone e importi</Label>
            {!entry.id && (
              <Segmented
                block
                label="Come dividere"
                value={amountMode}
                onChange={setAmountModeAndValues}
                options={[{ value: "individual", label: "Importo per persona" }, { value: "equal", label: "Dividi il totale" }]}
              />
            )}
            {!entry.id && amountMode === "equal" && (
              <div className="mt-4">
                <Label>Importo totale €</Label>
                <Input required data-modal-invalid={String(splitIsInvalid)} type="number" min={(people.length / 100).toFixed(2)} step="0.01" value={totalAmount} onChange={(event) => setTotalAmount(event.target.value)} />
                <p className="text-xs text-muted mt-1">Le quote automatiche si dividono equamente il residuo; gli eventuali centesimi residui vengono distribuiti per mantenere il totale esatto.</p>
              </div>
            )}
            {people.map((person, index) => (
              <div key={index} className="mt-2 rounded-xl border border-line bg-raised p-3">
                <div className="mb-4">
                  <Label>Contatto in Rubrica (facoltativo)</Label>
                  <Select
                    value={person.contattoId || ""}
                    onChange={(event) => selectContact(index, event.target.value)}
                    disabled={!availableContacts.length}
                  >
                    <option value="">{availableContacts.length ? "Seleziona un contatto..." : "Rubrica vuota"}</option>
                    {availableContacts.map((contact) => {
                      const details = [contact.email, contact.telefono].filter(Boolean).join(" · ");
                      return (
                        <option key={contact.id} value={contact.id}>
                          {contactFullName(contact)}{details ? ` · ${details}` : ""}
                        </option>
                      );
                    })}
                  </Select>
                  {!availableContacts.length && <p className="mt-1 text-xs text-muted">Aggiungi prima un contatto nella Rubrica.</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Persona</Label><Input required data-modal-invalid={String(!person.persona.trim())} value={person.persona} onChange={(event) => setPerson(index, "persona", event.target.value)} placeholder="Es. Marco" /></div>
                  {entry.id || amountMode === "individual" ? (
                    <div><Label>Importo €</Label><Input required type="number" min="0.01" step="0.01" value={person.importo} onChange={(event) => setPerson(index, "importo", event.target.value)} /></div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between">
                        <Label>Quota €</Label>
                        {person.manualAmount && (
                          <button type="button" onClick={() => resetPersonAmount(index)} className="mb-1 text-xs text-accent-ink hover:text-accent-ink">
                            Reset
                          </button>
                        )}
                      </div>
                      <Input
                        required
                        type="number"
                        min="0.01"
                        max={maxPersonAmount(index).toFixed(2)}
                        step="0.01"
                        value={person.manualAmount ? person.importo : split.amounts[index].toFixed(2)}
                        onChange={(event) => setPerson(index, "importo", event.target.value)}
                      />
                    </div>
                  )}
                </div>
                <div className="flex items-end gap-2 mt-4">
                  <div className="flex-1"><Label>Email (facoltativa)</Label><Input type="email" autoComplete="email" value={person.email} onChange={(event) => setPerson(index, "email", event.target.value)} placeholder="nome@esempio.it" /></div>
                  {!entry.id && people.length > 1 && (
                    <button type="button" onClick={() => setPeople((current) => current.filter((_, personIndex) => personIndex !== index))} aria-label={`Rimuovi ${person.persona || "persona"}`} className="mb-1 rounded-full border border-line p-2 text-muted hover:text-down">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!entry.id && (
            <BtnGhost type="button" onClick={() => setPeople((current) => [...current, { persona: "", importo: "", email: "" }])} className="w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />Aggiungi persona
            </BtnGhost>
          )}
          {!entry.id && amountMode === "equal" && splitIsInvalid && (
            <p className="text-xs text-down">
              {split.unallocatedCents < 0
                ? `Gli importi impostati superano il totale di ${eur(-split.unallocatedCents / 100)}.`
                : split.automaticCount > 0
                  ? "Il residuo non basta per assegnare almeno 0,01 € a ogni quota automatica."
                  : `Restano ${eur(split.unallocatedCents / 100)} da assegnare. Ripristina una quota automatica o modifica gli importi.`}
            </p>
          )}
          {!entry.id && <p className="text-xs text-muted">Motivo, scadenza, note e spesa collegata saranno condivisi; l’email è specifica per ogni persona.</p>}
        </div>
        <div><Label>Motivo</Label><Input value={form.descrizione} onChange={(event) => set("descrizione", event.target.value)} placeholder="Es. Cena, viaggio, prestito…" /></div>
        <div>
          <Label>Conto per il rimborso</Label>
          <Select value={form.contoRimborso} onChange={(event) => set("contoRimborso", event.target.value)}>
            <option value="">Seleziona un conto</option>
            {accounts.filter((account) => account.iban?.trim()).map((account) => (
              <option key={account.id} value={account.id}>{account.nome} · {account.iban}</option>
            ))}
          </Select>
          {!accounts.some((account) => account.iban?.trim()) && <p className="text-xs text-muted mt-1">Inserisci prima l’IBAN nelle impostazioni di un conto per includerlo nell’email.</p>}
        </div>
        <div>
          <Label>Collega a una spesa (facoltativo)</Label>
          {form.movimentoId ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-raised px-3">
              <p className="min-w-0 flex-1 truncate py-2 text-sm text-ink">{collegata ? `${collegata.note || "Spesa"}, ${fmtDate(collegata.data)}, ${eur(collegata.importo)}` : "Movimento non disponibile"}</p>
              <button type="button" disabled={Number(entry?.riscosso) > 0} onClick={() => set("movimentoId", "")} className="min-h-11 px-2 text-sm text-muted hover:text-ink disabled:opacity-40">Togli</button>
            </div>
          ) : !(Number(entry?.riscosso) > 0) && (
            <>
              <Input type="search" value={cerca} onChange={(event) => setCerca(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} placeholder="Cerca per descrizione, importo o data" />
              <ul className="mt-1 divide-y divide-line">
                {trovate.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => set("movimentoId", t.id)} className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left hover:bg-field-muted">
                      <span className="min-w-0 truncate text-sm text-ink">{t.note || "Spesa"}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted">{fmtDate(t.data)}, {eur(t.importo)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!trovate.length && <p className="mt-1 text-xs text-muted">Nessuna spesa trovata.</p>}
            </>
          )}
          {form.movimentoId && <p className="text-xs text-muted mt-1">I rimborsi ridurranno l'importo di questa spesa e aggiorneranno il tag “Da prendere”.</p>}
          {!form.movimentoId && Number(entry?.riscosso) > 0 && <p className="text-xs text-muted mt-1">Non puoi collegare una spesa dopo aver registrato rimborsi non collegati.</p>}
        </div>
        <div><Label>Scadenza (facoltativa)</Label><Input type="date" value={form.scadenza} onChange={(event) => set("scadenza", event.target.value)} /></div>
        <div><Label>Note (facoltative)</Label><Input value={form.note} onChange={(event) => set("note", event.target.value)} /></div>
        <div className="modal-actions flex justify-end gap-2 pt-2">
          {entry.id && <BtnDanger type="button" onClick={onDelete} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit" aria-disabled={splitIsInvalid} className={splitIsInvalid ? "opacity-40 cursor-not-allowed" : ""}>{entry.id ? "Salva credito" : "Aggiungi crediti"}</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
