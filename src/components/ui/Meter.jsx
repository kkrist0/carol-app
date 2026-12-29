import { tinted } from "../charts/chartTheme";

/** La barra delle proporzioni, uguale per patrimonio, budget, obiettivi e categorie.
 *  segments: [{ key, value, color }]. Con max la parte non usata resta vuota. */
export const Meter = ({ segments, max, label, className = "h-2" }) => {
  const filled = segments.filter((segment) => segment.value > 0);
  const used = filled.reduce((sum, segment) => sum + segment.value, 0);
  const rest = Math.max(0, (max || 0) - used);
  return (
    <div role="img" aria-label={label} className={`flex gap-0.5 overflow-hidden rounded-full bg-line ${className}`}>
      {filled.map((segment) => (
        // con più parti restano tondi solo i due estremi della barra, ritagliati dal contenitore
        <div key={segment.key} className={`transition-[flex-grow] duration-500 ${filled.length > 1 ? "" : "rounded-full"}`}style={{ flex: `${segment.value / (used + rest)} 1 0%`, background: tinted(segment.color) }} />
      ))}
      {rest > 0 && <div style={{ flex: `${rest / (used + rest)} 1 0%` }} />}
    </div>
  );
};
