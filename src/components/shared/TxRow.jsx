import { memo, useState } from "react";
import { ArrowRight, ArrowRightLeft, Check } from "lucide-react";
import { categoryName, todayISO } from "../../utils/helpers";
import { countsFrom } from "../../utils/finance";
import { CompanyLogo } from "./CompanyLogo";
import { Dot, ListRow } from "../ui/ListRow";
import { AccountIcon } from "./AccountIcon";

// il pallino indica la categoria, l’icona del tipo il conto
const Category = ({ color, children }) => (
  <span className="flex min-w-0 max-w-[60%] shrink-0 items-center gap-2 text-ink">
    <Dot color={color} />
    <span className="truncate">{children}</span>
  </span>
);
const Account = ({ account, fallback }) => (
  <span className="flex min-w-0 items-center gap-1">
    <AccountIcon type={account?.tipo} color={account?.colore} className="h-4 w-4" />
    <span className="truncate">{account?.nome || fallback}</span>
  </span>
);

// `selected` c'è solo mentre si scelgono più movimenti: i trasferimenti non si scelgono.
// `giorno` serve dove l'elenco non è diviso per data.
// `importo` arriva già scritto: con `memo`, la riga non si accorgerebbe che è cambiata la valuta.
export const TxRow = memo(function TxRow({ t, c, conto, contoDest, onEdit, selected, importo, giorno }) {
  const isIn = t.tipo === "entrata";
  const isTr = t.tipo === "trasferimento";
  const futuro = t.data > todayISO() ? (countsFrom(t) > todayISO() ? "in programma" : "già nel saldo") : null;
  const categoryColor = c?.colore || "#a8acb0";
  const initial = (c?.nome || "").trim().charAt(0).toLocaleUpperCase("it-IT") || "•";
  const [logoStatus, setLogoStatus] = useState({ name: null, loaded: false });
  const hasCompanyLogo = Boolean(t.compagnia && logoStatus.name === t.compagnia && logoStatus.loaded);

  return (
    <ListRow
      onClick={() => onEdit(t)}
      pressed={isTr ? undefined : selected}
      lead={selected !== undefined && !isTr ? (
        <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-accent bg-accent text-on-accent" : "border-edge"}`}>
          {selected && <Check className="h-5 w-5" />}
        </span>
      ) : (
        <span
          className="grid h-10 w-10 shrink-0 select-none place-items-center overflow-hidden rounded-full text-body font-bold text-ink"
          style={hasCompanyLogo ? undefined : { background: `color-mix(in srgb, ${isTr ? "var(--muted)" : categoryColor} 28%, var(--card))` }}
        >
          {isTr ? (
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
          ) : t.compagnia ? (
            <CompanyLogo
              name={t.compagnia}
              className="h-full w-full object-contain"
              fallbackNode={<span>{initial}</span>}
              onLoad={() => setLogoStatus({ name: t.compagnia, loaded: true })}
              onError={() => setLogoStatus({ name: t.compagnia, loaded: false })}
            />
          ) : (
            initial
          )}
        </span>
      )}
      title={t.note || (isTr ? "Trasferimento tra conti" : categoryName(t, c))}
      meta={
        <>
          {futuro && <span className="shrink-0 rounded-full border border-edge px-2">{futuro}</span>}
          <span className="flex min-w-0 max-w-full items-center gap-2">
            {giorno && <><span className="shrink-0">{giorno}</span><span aria-hidden="true" className="h-4 w-px shrink-0 bg-edge" /></>}
            {isTr ? (
              <>
                <Account account={conto} fallback="?" />
                <ArrowRight className="h-4 w-4 shrink-0" aria-label="verso" />
                <Account account={contoDest} fallback="?" />
              </>
            ) : (
              <>
                <Category color={categoryColor}>
                  <span className={t.sottocategoria ? "hidden sm:inline" : undefined}>{categoryName(t, c)}</span>
                  {t.sottocategoria && (
                    <>
                      <span className="hidden sm:inline"> › </span>
                      {t.sottocategoria}
                    </>
                  )}
                </Category>
                <span aria-hidden="true" className="h-4 w-px shrink-0 bg-edge" />
                <Account account={conto} fallback="Conto non disponibile" />
              </>
            )}
          </span>
        </>
      }
      trailing={
        <span className={`shrink-0 whitespace-nowrap text-body font-semibold tabular-nums ${isIn ? "text-up" : isTr ? "text-muted" : "text-down"}`}>
          {isIn ? "+" : isTr ? "" : "−"}{importo}
        </span>
      }
    />
  );
});
