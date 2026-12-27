/** Testata uguale in tutte le pagine: nome della sezione e, a destra, le sue azioni. */
// aside resta accanto al titolo anche sul telefono, dove il resto va a capo
export const PageHeader = ({ title, wide, aside, children }) => (
  <header className="page-header mb-5">
    <div style={aside ? { flexBasis: "6rem" } : undefined}><h1 className="font-display text-[1.75rem] leading-tight text-ink">{title}</h1></div>
    {aside}
    {children && <div className={`flex flex-wrap items-center gap-2 ${wide ? "w-full sm:w-auto" : ""}`}>{children}</div>}
  </header>
);
