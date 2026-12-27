import { todayISO } from "../../utils/helpers";

/** Un movimento futuro entra nel saldo alla sua data, a meno che sia già stato pagato o incassato. */
export function ContaSubito({ data, value, onChange }) {
  const today = todayISO();
  if (data <= today) return null;
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm text-muted">
      <input type="checkbox" className="mt-1" checked={!!value && value < data} onChange={(e) => onChange(e.target.checked ? today : "")} />
      <span><span className="text-ink">Conta già da oggi</span> · senza spunta entra in saldo e patrimonio solo alla data scelta.</span>
    </label>
  );
}
