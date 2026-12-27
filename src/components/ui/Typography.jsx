import { useCountUp } from "../../hooks/useCountUp";
import { eur } from "../../utils/helpers";

export const CountEur = ({ value, cls }) => {
  const v = useCountUp(value);
  return <span className={cls}>{eur(v)}</span>;
};

export const Chip = ({ children, tone = "muted" }) => {
  const tones = {
    up: "border-up/40 text-up",
    down: "border-down/40 text-down",
    muted: "border-line text-muted",
  };
  return <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${tones[tone]}`}>{children}</span>;
};

export const EmptyState = ({ text }) => <p className="py-6 text-center text-sm text-muted">{text}</p>;
