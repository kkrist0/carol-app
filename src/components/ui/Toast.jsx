import { Check, TriangleAlert } from "lucide-react";

/** Avviso breve. La regione resta sempre in pagina, altrimenti VoiceOver non lo annuncia. */
export const Toast = ({ toast, onClose }) => (
  <div role="status" aria-live="polite">
    {toast && (
      <div key={toast.id} className="toast flex items-center gap-2 rounded-full border border-edge bg-raised shadow-raised py-2 pl-4 pr-2 text-sm text-ink">
        {toast.error
          ? <TriangleAlert className="h-4 w-4 shrink-0 text-down" aria-hidden="true" />
          : <Check className="h-4 w-4 shrink-0 text-up" aria-hidden="true" />}
        <span className="min-w-0 py-1 pr-2">{toast.message}</span>
        {toast.undo && (
          <button type="button" onClick={() => { onClose(); toast.undo(); }} className="min-h-9 shrink-0 rounded-full px-3 font-semibold text-accent-ink hover:bg-field-muted">
            Annulla
          </button>
        )}
      </div>
    )}
  </div>
);
