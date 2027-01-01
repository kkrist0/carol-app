import { useCountUp } from "../../hooks/useCountUp";
import { eur } from "../../utils/helpers";

export const CountEur = ({ value, cls }) => {
  const v = useCountUp(value);
  return <span className={cls}>{eur(v)}</span>;
};

/** Percentuale che scorre; con `value` null non si vede, ma resta montata e al ritorno riparte da zero. */
export const CountPct = ({ value, cls }) => {
  const v = useCountUp(value ?? 0);
  return value == null ? null : <span className={cls}>{Math.round(v)}%</span>;
};

export const Chip = ({ children, tone = "muted" }) => {
  const tones = {
    up: "border-up/40 text-up",
    down: "border-down/40 text-down",
    warn: "border-warn/40 text-warn",
    muted: "border-line text-muted",
  };
  return <span className={`whitespace-nowrap rounded-full border px-2 py-1 text-xs ${tones[tone]}`}>{children}</span>;
};

export const EmptyState = ({ text }) => <p className="py-6 text-center text-sm text-muted">{text}</p>;
