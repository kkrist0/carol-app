import { useEffect, useId, useRef } from "react";
const FIELD = "w-full rounded-xl min-h-10 border border-edge bg-raised px-3 py-1 text-body text-ink outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-50";

export const Input = (props) => <input {...props} className={`${FIELD} ${props.className || ""}`} />;
export const Select = (props) => <select {...props} className={`${FIELD} [&>option]:bg-raised ${props.className || ""}`} />;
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
  return <label ref={ref} className="mb-2 block text-sm text-muted">{children}</label>;
}
