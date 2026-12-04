import { useState } from "react";
import { Mail, Phone, Plus, Trash2, UserRound } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/Buttons";
import { Card } from "../components/Card";
import { Input, Label } from "../components/Forms";
import Modal from "../components/Modal";
import { contactFullName } from "../utils/contacts";
import { uid } from "../utils/helpers";

export function Rubrica({ data, update, notify, setConfirmDlg }) {
  const [editing, setEditing] = useState(null);
  const contacts = [...(data.contacts || [])].sort((a, b) => (
    contactFullName(a).localeCompare(contactFullName(b), "it-IT")
  ));

  const saveContact = (fields) => {
    if (editing.id && !contacts.some((contact) => contact.id === editing.id)) {
      notify("Il contatto non è più disponibile. Ricarica la Rubrica e riprova.");
      return;
    }

    update((draft) => {
      if (!Array.isArray(draft.contacts)) draft.contacts = [];
      if (editing.id) {
        const contact = draft.contacts.find((entry) => entry.id === editing.id);
        const previousName = contactFullName(contact);
        const previousEmail = String(contact.email || "").trim();
        Object.assign(contact, fields);

        const name = contactFullName(contact);
        if (previousName !== name || previousEmail !== contact.email) {
          draft.credits = (draft.credits || []).map((credit) => (
            credit.contattoId === contact.id
              ? { ...credit, persona: name, email: contact.email }
              : credit
          ));
        }
      } else {
        draft.contacts.push({ id: uid(), ...fields });
      }
      return draft;
    });

    notify(editing.id ? "Contatto aggiornato" : "Contatto aggiunto");
    setEditing(null);
  };

  const deleteContact = (contact) => setConfirmDlg({
    msg: `Eliminare "${contactFullName(contact)}" dalla Rubrica? I crediti collegati manterranno nome ed email, ma non saranno più collegati al contatto.`,
    onOk: () => {
      update((draft) => {
        draft.contacts = (draft.contacts || []).filter((entry) => entry.id !== contact.id);
        draft.credits = (draft.credits || []).map((credit) => (
          credit.contattoId === contact.id
            ? { ...credit, contattoId: null }
            : credit
        ));
        return draft;
      });
      notify("Contatto eliminato");
    },
  });

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <header className="mb-5 flex items-end justify-between gap-3" style={{ animation: "fadeUp .5s both" }}>
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Rubrica personale</p>
          <h1 className="mt-1 font-display text-xl text-white sm:text-2xl">Rubrica</h1>
          <p className="mt-1 text-xs text-slate-400">Persone con cui condividi spesso pagamenti e crediti.</p>
        </div>
        <BtnPrimary onClick={() => setEditing({})}>
          <Plus className="mr-1 inline h-4 w-4" />Nuovo contatto
        </BtnPrimary>
      </header>

      {contacts.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {contacts.map((contact, index) => (
            <Card key={contact.id} className="p-4 sm:p-5" delay={60 + index * 35}>
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-400/10 text-indigo-200">
                  <UserRound className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-white">{contactFullName(contact)}</p>
                  {contact.email && (
                    <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-400">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{contact.email}</span>
                    </p>
                  )}
                  {contact.telefono && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span>{contact.telefono}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <BtnGhost onClick={() => setEditing(contact)} className="px-3! py-1.5! text-xs!">Modifica</BtnGhost>
                <button
                  type="button"
                  onClick={() => deleteContact(contact)}
                  aria-label={`Elimina ${contactFullName(contact)} dalla Rubrica`}
                  className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-400/10 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-6" hover={false}>
          <p className="text-center text-sm text-slate-400">La Rubrica è vuota. Aggiungi un contatto per selezionarlo rapidamente nei crediti.</p>
        </Card>
      )}

      {editing && (
        <ContactModal
          key={editing.id || "new"}
          contact={editing}
          onClose={() => setEditing(null)}
          onSave={saveContact}
        />
      )}
    </div>
  );
}

function ContactModal({ contact, onClose, onSave }) {
  const [form, setForm] = useState(() => ({
    nome: contact.nome || "",
    cognome: contact.cognome || "",
    email: contact.email || "",
    telefono: contact.telefono || "",
  }));
  const isEdit = Boolean(contact.id);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const save = (event) => {
    event.preventDefault();
    const fields = {
      nome: form.nome.trim(),
      cognome: form.cognome.trim(),
      email: form.email.trim(),
      telefono: form.telefono.trim(),
    };
    if (!fields.nome) return;
    onSave(fields);
  };

  return (
    <Modal open onClose={onClose} title={isEdit ? "Modifica contatto" : "Nuovo contatto"}>
      <form onSubmit={save} className="space-y-3">
        <div>
          <Label>Nome</Label>
          <Input required data-modal-invalid={String(!form.nome.trim())} value={form.nome} onChange={(event) => set("nome", event.target.value)} autoComplete="given-name" placeholder="Es. Simone" />
        </div>
        <div>
          <Label>Cognome (facoltativo)</Label>
          <Input value={form.cognome} onChange={(event) => set("cognome", event.target.value)} autoComplete="family-name" placeholder="Es. Rossi" />
        </div>
        <div>
          <Label>Email (facoltativa)</Label>
          <Input type="email" value={form.email} onChange={(event) => set("email", event.target.value)} autoComplete="email" placeholder="nome@esempio.it" />
        </div>
        <div>
          <Label>Telefono (facoltativo)</Label>
          <Input type="tel" value={form.telefono} onChange={(event) => set("telefono", event.target.value)} autoComplete="tel" placeholder="+39 333 123 4567" />
        </div>
        <div className="modal-actions flex justify-end gap-2 pt-2">
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit">{isEdit ? "Salva" : "Aggiungi"}</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
