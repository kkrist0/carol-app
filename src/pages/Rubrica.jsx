import { useState } from "react";
import { Mail, Phone, Plus, Trash2 } from "lucide-react";
import { BtnDanger, BtnGhost, BtnModifica, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Input, Label } from "../components/ui/Forms";
import Modal from "../components/ui/Modal";
import { contactFullName } from "../utils/contacts";
import { uid } from "../utils/helpers";

export function Rubrica({ data, update, notify, setConfirmDlg }) {
  const [editing, setEditing] = useState(null);
  const contacts = [...(data.contacts || [])].sort((a, b) => (
    contactFullName(a).localeCompare(contactFullName(b), "it-IT")
  ));

  const saveContact = (fields) => {
    if (editing.id && !contacts.some((contact) => contact.id === editing.id)) {
      notify("Il contatto non è più disponibile. Ricarica la Rubrica e riprova.", { error: true });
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
    title: "Eliminare il contatto?",
    ok: "Elimina contatto",
    msg: `${contactFullName(contact)} esce dalla Rubrica. I crediti collegati tengono nome ed email.`,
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
      setEditing(null);
      notify("Contatto eliminato");
    },
  });

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Rubrica" primary={<BtnPrimary onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo contatto</BtnPrimary>} />

      {contacts.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {contacts.map((contact) => (
            <Card key={contact.id} className="p-4 sm:p-6">
              <div className="flex flex-wrap items-start gap-3">
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-field-muted font-display text-ink">
                  {contactFullName(contact).slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1 basis-28">
                  <p className="truncate text-body font-semibold text-ink">{contactFullName(contact)}</p>
                  {contact.email && (
                    <p className="mt-1 flex min-w-0 items-center gap-2 truncate text-xs text-muted">
                      <Mail className="h-4 w-4 shrink-0" />
                      <span className="truncate">{contact.email}</span>
                    </p>
                  )}
                  {contact.telefono && (
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <Phone className="h-4 w-4 shrink-0" />
                      <span>{contact.telefono}</span>
                    </p>
                  )}
                </div>
                <BtnModifica nome={contactFullName(contact)} onClick={() => setEditing(contact)} className="-mr-3 -mt-0.5" />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-6 text-center">
          <p className="mb-4 text-sm text-muted">La Rubrica è vuota. Aggiungi un contatto per selezionarlo rapidamente nei crediti.</p>
          <BtnGhost onClick={() => setEditing({})}>Aggiungi il primo contatto</BtnGhost>
        </Card>
      )}

      {editing && (
        <ContactModal
          key={editing.id || "new"}
          contact={editing}
          onClose={() => setEditing(null)}
          onDelete={() => deleteContact(editing)}
          onSave={saveContact}
        />
      )}
    </div>
  );
}

function ContactModal({ contact, onClose, onSave, onDelete }) {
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
      <form onSubmit={save} className="space-y-4">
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
          {isEdit && <BtnDanger type="button" onClick={onDelete} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit">{isEdit ? "Salva contatto" : "Aggiungi contatto"}</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
