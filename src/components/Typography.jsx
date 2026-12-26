import { useCountUp } from "../hooks/useCountUp";
import { eur } from "../utils/helpers";

export const CountEur = ({ value, cls }) => {
  const v = useCountUp(value);
  return <span className={cls}>{eur(v)}</span>;
};

export const Chip = ({ children, tone = "muted" }) => {
  const tones = {
    up: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20",
    down: "text-rose-300 bg-rose-400/10 border-rose-400/20",
    muted: "text-slate-300 bg-white/5 border-white/10",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full border ${tones[tone]}`}>{children}</span>;
};

export const EmptyState = ({ text }) => <p className="text-sm text-slate-500 py-6 text-center">{text}</p>;
