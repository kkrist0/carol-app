import { useState } from "react";
import Modal from "../ui/Modal";
import { BtnGhost, BtnPrimary } from "../ui/Buttons";

const LABELS = {
  transactions: "Movimento",
  accounts: "Conto",
  categories: "Categoria",
  credits: "Credito",
  contacts: "Contatto",
  trips: "Viaggio",
  settings: "Impostazione",
};

export function SyncConflictDialog({ conflicts, onResolve }) {
  const [choices, setChoices] = useState({});
  const allResolved = conflicts.every((conflict) => (
    choices[`${conflict.collection}:${conflict.id}`]
  ));

  return (
    <Modal open onClose={() => {}} title="Modifiche da confrontare">
      <p className="mb-4 text-sm text-ink">
        Due dispositivi hanno modificato gli stessi dati mentre erano offline.
        Scegli quale copia mantenere per ogni elemento; le altre modifiche non coinvolte restano unite.
      </p>
      <div className="max-h-[55vh] space-y-3 overflow-y-auto">
        {conflicts.map((conflict) => {
          const key = `${conflict.collection}:${conflict.id}`;
          const choice = choices[key];
          return (
            <section key={key} className="rounded-[10px] border border-line bg-raised p-3">
              <h2 className="text-sm font-semibold text-ink">
                {LABELS[conflict.collection] || conflict.collection}: {conflict.id}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {conflict.local === undefined ? "La copia locale è stata eliminata." : "La copia locale è stata modificata."}
                {" "}
                {conflict.remote === undefined ? "La copia cloud è stata eliminata." : "La copia cloud è stata modificata."}
              </p>
              <div className="mt-3 flex gap-2">
                <BtnGhost
                  type="button"
                  aria-pressed={choice === "local"}
                  className={choice === "local" ? "!border-accent !bg-accent-soft !text-accent-ink" : ""}
                  onClick={() => setChoices((current) => ({ ...current, [key]: "local" }))}
                >
                  Mantieni locale
                </BtnGhost>
                <BtnGhost
                  type="button"
                  aria-pressed={choice === "remote"}
                  className={choice === "remote" ? "!border-accent !bg-accent-soft !text-accent-ink" : ""}
                  onClick={() => setChoices((current) => ({ ...current, [key]: "remote" }))}
                >
                  Mantieni cloud
                </BtnGhost>
              </div>
            </section>
          );
        })}
      </div>
      <div className="modal-actions mt-5 flex justify-end">
        <BtnPrimary type="button" disabled={!allResolved} onClick={() => onResolve(choices)}>
          Applica le scelte
        </BtnPrimary>
      </div>
    </Modal>
  );
}
