import { eur } from "../../utils/helpers";

export const ChartTip = ({ active, payload, label, titolo }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[10px] border border-edge bg-raised px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 text-muted">{titolo ? titolo(label) : label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 py-0.5 text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />
          <span>{p.name}</span>
          <b className="ml-auto pl-3 tabular-nums">{eur(p.value)}</b>
        </div>
      ))}
    </div>
  );
};
