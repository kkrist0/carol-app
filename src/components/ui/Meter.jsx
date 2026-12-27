/** La barra delle proporzioni, uguale per patrimonio, budget, obiettivi e categorie.
 *  segments: [{ key, value, color }]. Con max la parte non usata resta vuota. */
export const Meter = ({ segments, max, label, className = "h-2" }) => {
  const filled = segments.filter((segment) => segment.value > 0);
  const used = filled.reduce((sum, segment) => sum + segment.value, 0);
  const rest = Math.max(0, (max || 0) - used);
  return (
    <div role="img" aria-label={label} className={`flex gap-0.5 overflow-hidden rounded-full bg-line ${className}`}>
      {filled.map((segment) => (
        <div key={segment.key} className="rounded-full transition-[flex-grow] duration-500" style={{ flex: `${segment.value / (used + rest)} 1 0%`, background: segment.color }} />
      ))}
      {rest > 0 && <div style={{ flex: `${rest / (used + rest)} 1 0%` }} />}
    </div>
  );
};
