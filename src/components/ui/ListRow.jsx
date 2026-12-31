export const Dot = ({ color }) => <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />;

/** Riga di elenco: simbolo, titolo e dettagli, importo a destra. I testi arrivano al filo del divisore, l'evidenza sporge di 6px. */
export function ListRow({ lead, title, meta, trailing, onClick, pressed, className = "", style }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={pressed}
      style={style}
      className={`flex w-full items-center gap-3 rounded-xl py-3 text-left ${onClick ? "cursor-pointer transition-colors hover:bg-field-muted hover:shadow-[-6px_0_var(--field-muted),6px_0_var(--field-muted)] active:bg-field-muted" : ""} ${className}`}
    >
      {lead}
      {/* l'importo sta sulla riga del titolo, così i dettagli hanno tutta la larghezza */}
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="line-clamp-2 min-w-0 break-words text-body leading-5 text-ink">{title}</span>
          {trailing}
        </span>
        {meta && <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 text-muted">{meta}</span>}
      </span>
    </Tag>
  );
}
