import { todayISO } from "../../utils/helpers";

/** Un movimento futuro entra nel saldo alla sua data, a meno che sia già stato pagato o incassato. */
export function ContaSubito({ data, value, onChange }) {
  const today = todayISO();
  if (data <= today) return null;
  return (
    <label className="flex items-start gap-2 text-xs text-slate-400 cursor-pointer">
      <input type="checkbox" className="mt-0.5" checked={!!value && value < data} onChange={(e) => onChange(e.target.checked ? today : "")} />
      <span><span className="text-slate-200">Conta già da oggi</span> · senza spunta entra in saldo e patrimonio solo alla data scelta.</span>
    </label>
  );
}
