import { useEffect, useId, useRef } from "react";
const FIELD = "w-full rounded-xl min-h-10 border border-edge bg-raised px-3 py-1 text-body text-ink outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-50";

export const Input = (props) => <input {...props} className={`${FIELD} ${props.className || ""}`} />;
export const Select = (props) => <select {...props} className={`${FIELD} [&>option]:bg-raised ${props.className || ""}`} />;
/** Acceso o spento, con la spiegazione accanto. `pericolo`: accenderlo cancella qualcosa. */
export const Interruttore = ({ checked, onChange, pericolo, children }) => {
  const [riga, pista] = pericolo ? ["border-down/40 bg-down/10", "bg-down"] : ["border-accent bg-accent-soft", "bg-accent"];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex min-h-11 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm text-ink transition-colors ${checked ? riga : "border-line bg-raised"}`}
    >
      <span className={`relative h-5.5 w-10 shrink-0 rounded-full transition-colors ${checked ? pista : "bg-edge"}`}>
        <span className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform ${checked ? "translate-x-4.5" : ""}`} />
      </span>
      <span>{children}</span>
    </button>
  );
};
/** Si collega da sé al campo che la segue: VoiceOver lo nomina e il tocco sull'etichetta lo attiva. */
export function Label({ children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dopo = ref.current.nextElementSibling;
    const campo = dopo?.matches("input, select, textarea") ? dopo : dopo?.querySelector("input, select, textarea");
    if (!campo) return;
    campo.id ||= id;
    ref.current.htmlFor = campo.id;
  });
  return <label ref={ref} className="mb-2 block break-words text-sm text-muted">{children}</label>;
}
