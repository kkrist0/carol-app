/** Testata uguale in tutte le pagine: nome della sezione e, a destra, le sue azioni. */
// tabs, secondary e primary: in fila a destra; sul telefono primary sale accanto al titolo, gli altri due
// vanno sotto, a tutta larghezza (da qui max-sm:!contents, che scioglie il contenitore comune)
export const PageHeader = ({ title, wide, tabs, secondary, primary, children }) => (
  <header className="page-header mb-5">
    <div><h1 className="font-display text-[1.75rem] leading-tight text-ink">{title}</h1></div>
    {children && <div className={`flex flex-wrap items-center gap-2 ${wide ? "w-full sm:w-auto" : ""}`}>{children}</div>}
    {(tabs || primary) && (
      <div className="flex flex-wrap items-center gap-2 max-sm:!contents">
        {tabs && <div className="max-sm:order-2 max-sm:w-full max-sm:[&>div]:w-full max-sm:[&_button]:flex-1">{tabs}</div>}
        {secondary && <div className="max-sm:order-3 max-sm:w-full max-sm:[&>button]:min-h-[2.875rem] max-sm:[&>button]:w-full">{secondary}</div>}
        {primary && <div className="max-sm:order-1 max-sm:[&>button]:min-h-[2.875rem] max-sm:[&>button]:min-w-24">{primary}</div>}
      </div>
    )}
  </header>
);
