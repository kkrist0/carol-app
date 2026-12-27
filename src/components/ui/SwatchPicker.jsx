import { Check } from "lucide-react";
import { COLOR_SET } from "../../config/constants";

/** Griglia di emoji. children: eventuale campo per un'emoji scritta a mano. */
export const EmojiPicker = ({ icons, value, onChange, className = "grid-cols-7 sm:grid-cols-9", children }) => (
  <div className={`grid gap-1.5 ${className}`}>
    {icons.map((icon) => (
      <button key={icon} type="button" aria-pressed={value === icon} onClick={() => onChange(icon)} className={`grid aspect-square place-items-center rounded-[10px] border text-base ${value === icon ? "border-accent bg-accent-soft" : "border-line bg-raised hover:bg-field-muted"}`}>
        {icon}
      </button>
    ))}
    {children}
  </div>
);

export const ColorPicker = ({ value, onChange }) => {
  const custom = !COLOR_SET.includes(value);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-8 gap-2.5">
        {COLOR_SET.map((color) => (
          <button key={color} type="button" aria-label={`Colore ${color}`} aria-pressed={value === color} onClick={() => onChange(color)} className={`grid aspect-square w-full max-w-10 place-items-center justify-self-center rounded-full border border-line ${value === color ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : ""}`} style={{ background: color }}>
            {value === color && <Check className="h-4 w-4 text-on-accent" strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <label className={`relative flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-full border pl-2 pr-4 text-sm text-ink focus-within:ring-2 focus-within:ring-accent ${custom ? "border-ink" : "border-line hover:bg-field-muted"}`}>
        <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full" style={{ background: custom ? value : "conic-gradient(#fca5a5, #fde68a, #86efac, #67e8f9, #a5b4fc, #f0abfc, #fca5a5)" }}>
          {custom && <Check className="h-4 w-4 text-on-accent" strokeWidth={3} />}
        </span>
        Altro colore
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
};
