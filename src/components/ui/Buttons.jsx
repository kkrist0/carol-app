import { Pencil } from "lucide-react";

const BASE = "relative inline-flex min-h-10 items-center after:absolute after:inset-x-0 after:-inset-y-1 justify-center gap-2 rounded-full px-4 py-2 text-sm transition active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50";

// data-modal-submit: Modal controlla i campi obbligatori prima di lasciar passare il tocco
export const BtnPrimary = ({ children, className = "", ...p }) => <button data-modal-submit {...p} className={`${BASE} bg-accent font-semibold text-on-accent hover:brightness-110 ${className}`}>{children}</button>;
export const BtnGhost = ({ children, className = "", ...p }) => <button {...p} className={`${BASE} border border-edge text-ink hover:bg-field-muted ${className}`}>{children}</button>;
export const BtnDanger = ({ children, className = "", ...p }) => <button {...p} className={`${BASE} border border-down text-down hover:bg-down/10 ${className}`}>{children}</button>;
/** "Modifica" ha una sola forma in tutta l'app; `nome` dice al lettore di schermo che cosa. */
export const BtnModifica = ({ nome, className = "", ...p }) => (
  <button type="button" {...p} aria-label={`Modifica ${nome}`} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm text-muted transition-colors hover:bg-field-muted hover:text-ink ${className}`}>
    <Pencil className="h-4 w-4" aria-hidden="true" />Modifica
  </button>
);
