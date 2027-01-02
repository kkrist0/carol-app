import { useState, useMemo, useEffect, useCallback } from "react";
import { Check, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { axisDate, eur, firstYear, fmtDate, monthKey, todayISO, addMonthsMk, labelMk, labelMkShort } from "../utils/helpers";
import { creditPersonKey } from "../utils/contacts";
import { countsFrom, applyQuotes, budgetStatus, dailyAverage, dueLabel, mtdWindow, oldPricesDate, staleQuotes, upcomingPayments } from "../utils/finance";
import { Card } from "../components/ui/Card";
import { ChartTip } from "../components/charts/ChartTip";
import { AreaChart, CartesianGrid, Area, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { usePortfolio } from "../hooks/usePortfolio";
import { useCarrieraStats } from "../hooks/useCarriera";
import { marketData } from "../services/markets";
import { MonthNavigator } from "../components/shared/MonthNavigator";
import { CountEur, CountPct, EmptyState } from "../components/ui/Typography";
import { TxRow } from "../components/shared/TxRow";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { Meter } from "../components/ui/Meter";
import { StatGroup } from "../components/ui/StatGroup";
import { Dot, ListRow } from "../components/ui/ListRow";
import { AXIS, AXIS_Y, GRID, tinted } from "../components/charts/chartTheme";
import { PrimiPassi } from "../components/shared/PrimiPassi";
import { BtnGhost } from "../components/ui/Buttons";

// in cima a ogni riquadro: il dato che conta, e in piccolo che cosa dice
const Dato = ({ value, tone = "text-ink", children }) => (
  <p className={`font-display text-2xl tabular-nums ${tone}`}>{value} <span className="font-sans text-sm font-normal text-muted">{children}</span></p>
);

export function Dashboard({ patrimonio, isCurrentMonth, selMonth, setSelMonth, cur, series, chartRange, setChartRange, txs, catById, accById, data, update, setTxModal, setPage, openMovimenti }) {
  const budget = budgetStatus(data.budgets, cur.mt);
  const budgetOltre = budget.speso > budget.totale;
  // prima gli sforati, dal più grave, poi quelli a cui resta meno
  const vicini = [...budget.righe].sort((a, b) => (a.limite - a.speso) - (b.limite - b.speso)).slice(0, 4);
  // quanti ne servono perché le due card affiancate finiscano alla stessa altezza (con più di 4 budget c'è anche "Vedi tutti")
  const recenti = cur.mt.slice(0, budget.righe.length > 4 ? 5 : Math.max(3, vicini.length));
  const openCredits = useMemo(
    () => (data.credits || [])
      .filter((credit) => credit.importo > credit.riscosso)
      .sort((a, b) => (a.scadenza || "9999-12-31").localeCompare(b.scadenza || "9999-12-31")),
    [data.credits]
  );
  const creditsDue = openCredits.reduce((sum, credit) => sum + credit.importo - credit.riscosso, 0);
  const persone = new Set(openCredits.map((credit) => creditPersonKey(credit.persona, credit.email))).size;
  // le scadenze guardano avanti da oggi, qualunque mese si stia sfogliando
  const inScadenza = useMemo(() => upcomingPayments(data.recurringPayments || [], todayISO()), [data.recurringPayments]);
  const primoAvvio = !data.accounts.length || (!data.categories.length && !txs.length);

  /* La Dashboard può mostrare qualsiasi combinazione delle componenti patrimoniali. */
  const savedToggles = data.settings?.patrimonioToggles;
  const patrimonioToggles = useMemo(
    () => ({ liquidi: true, investimenti: true, tfr: false, crediti: false, ...savedToggles }),
    [savedToggles]
  );

  useEffect(() => {
    setChartRange(isCurrentMonth ? "MTD" : 30);
  }, [selMonth, isCurrentMonth, setChartRange]);

  const pf = usePortfolio(data.assets || [], data.trades || [], data.quotes || {}, data.portfolioSnapshots || []);
  const [isUpdatingQuotes, setIsUpdatingQuotes] = useState(false);

  /* Funzione per aggiornare le quotazioni, usata all'avvio e al click */
  const forceUpdateQuotes = useCallback(async (assets = pf.aperte) => {
    if (!assets || assets.length === 0 || isUpdatingQuotes) return;
    setIsUpdatingQuotes(true);

    // sul Riepilogo gli errori si ignorano: restano i prezzi di prima
    const { nuove } = await marketData.quoteTutte(assets);
    if (Object.keys(nuove).length) update((d) => applyQuotes(d, nuove, todayISO()));

    setIsUpdatingQuotes(false);
  }, [pf.aperte, isUpdatingQuotes, update]);

  // All'apertura aggiorna solo le quotazioni più vecchie di 15 minuti: ogni richiesta finisce anche sul cloud
  useEffect(() => {
    const stale = staleQuotes(pf.aperte || []);
    if (!stale.length) return undefined;
    const timer = setTimeout(() => forceUpdateQuotes(stale), 0);
    return () => clearTimeout(timer);
    
    // Diciamo a React di ignorare la regola, perché vogliamo che scatti SOLO al mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const carrieraStats = useCarrieraStats(data, new Date().getFullYear());

  const valueAtOrBefore = useCallback((rows, key, valueKey, mk) => {
    const sorted = (rows || []).filter((r) => r && r[key] && r[key] <= mk).sort((a, b) => a[key].localeCompare(b[key]));
    return sorted.length ? Number(sorted[sorted.length - 1][valueKey]) || 0 : 0;
  }, []);

  const investimentiAt = useCallback((mk) => {
    if (mk === monthKey(new Date())) return pf.valore || 0;
    return valueAtOrBefore(pf.timeline, "mese", "Valore", mk);
  }, [pf, valueAtOrBefore]);

  const tfrAt = useCallback((mk) => {
    if (mk === monthKey(new Date())) return carrieraStats.tfrTotale || 0;
    return valueAtOrBefore(carrieraStats.tfrSerie, "mk", "totale", mk);
  }, [carrieraStats, valueAtOrBefore]);

  const creditMovementDates = useMemo(
    () => new Map((data.transactions || [])
      .filter((transaction) => transaction.tipo === "spesa")
      .map((transaction) => [transaction.id, countsFrom(transaction)])),
    [data.transactions]
  );
  const today = todayISO();
  const creditsAtDate = useCallback((date) => (data.credits || []).reduce((sum, credit) => {
    const remaining = Math.max(0, credit.importo - credit.riscosso);
    if (!remaining) return sum;
    if (credit.movimentoId) {
      const movementDate = creditMovementDates.get(credit.movimentoId);
      return movementDate && movementDate <= date ? sum + remaining : sum;
    }
    // senza spesa collegata non si sa da quando c'è: vale per tutto il grafico, così non finge un salto di oggi
    return isCurrentMonth ? sum + remaining : sum;
  }, 0), [data.credits, creditMovementDates, isCurrentMonth]);

  const interpolateMonthly = useCallback((iso, getValueFn) => {
    const mk = monthKey(iso);
    const prevMk = addMonthsMk(mk, -1);
    
    const prevVal = getValueFn(prevMk);
    const currVal = getValueFn(mk);
    
    const d = parseInt(iso.slice(8, 10), 10); // estrae il giorno (es. 15)
    const nowIso = todayISO();
    
    // Se siamo nel mese in corso, interpoliamo fino a 'oggi'
    if (mk === monthKey(nowIso)) {
      const todayD = new Date().getDate();
      const frac = todayD > 0 ? d / todayD : 1;
      return prevVal + (currVal - prevVal) * Math.min(1, frac);
    } 
    // Altrimenti interpoliamo sull'intero mese (passato)
    else {
      const [y, m] = mk.split("-").map(Number);
      const daysInMonth = new Date(y, m, 0).getDate();
      const frac = d / daysInMonth;
      return prevVal + (currVal - prevVal) * frac;
    }
  }, []);

  const componentValues = useMemo(() => ({
    liquidi: patrimonio,
    investimenti: investimentiAt(selMonth),
    tfr: tfrAt(selMonth),
    crediti: creditsAtDate(selMonth === monthKey(today) ? today : `${selMonth}-31`),
  }), [patrimonio, selMonth, investimentiAt, tfrAt, creditsAtDate, today]);

  const patrimonioVisualizzato = useMemo(() => (
    (patrimonioToggles.liquidi ? componentValues.liquidi : 0) +
    (patrimonioToggles.investimenti ? componentValues.investimenti : 0) +
    (patrimonioToggles.tfr ? componentValues.tfr : 0) +
    (patrimonioToggles.crediti ? componentValues.crediti : 0)
  ), [patrimonioToggles, componentValues]);

  const togglePatrimonio = (key) => {
    const next = { ...patrimonioToggles, [key]: !patrimonioToggles[key] };
    update((d) => {
      d.settings = d.settings || {};
      d.settings.patrimonioToggles = next;
      return d;
    });
  };

  const seriePatrimonio = useMemo(() => series.map((point) => {
    const liquidi = point.valore || 0;
    
    // Invece del gradino secco, usiamo la nostra nuova interpolazione!
    const investimenti = interpolateMonthly(point.iso, investimentiAt);
    const tfr = interpolateMonthly(point.iso, tfrAt);
    const crediti = creditsAtDate(point.iso);
    
    return {
      ...point,
      valore: Math.round(
        (patrimonioToggles.liquidi ? liquidi : 0) +
        (patrimonioToggles.investimenti ? investimenti : 0) +
        (patrimonioToggles.tfr ? tfr : 0) +
        (patrimonioToggles.crediti ? crediti : 0)
      ),
    };
  }), [series, patrimonioToggles, investimentiAt, tfrAt, creditsAtDate, interpolateMonthly]);

  // in MTD il grafico può cominciare prima del mese: la variazione si misura dalla chiusura precedente
  const chiusuraMtd = chartRange === "MTD" ? mtdWindow(today).chiusura : null;
  const deltaPatrimonio = useMemo(() => {
    if (seriePatrimonio.length < 2) return 0;
    const first = (seriePatrimonio.find((p) => p.iso === chiusuraMtd) || seriePatrimonio[0]).valore || 0;
    const last = seriePatrimonio[seriePatrimonio.length - 1].valore || 0;
    return last - first;
  }, [seriePatrimonio, chiusuraMtd]);


  const patrimonioComponents = [
    { key: "liquidi", label: "Liquidità", val: componentValues.liquidi || 0, color: "#8B9DF9" },
    { key: "investimenti", label: "Investimenti", val: componentValues.investimenti || 0, color: "var(--accent)" },
    { key: "tfr", label: carrieraStats.tfr.fondo ? "TFR e fondo pensione" : "TFR", val: componentValues.tfr || 0, color: "#5EEAD4" },
    { key: "crediti", label: "Crediti", val: componentValues.crediti || 0, color: "#FDBA74" },
  ];
  const activeComponents = patrimonioComponents.filter((item) => patrimonioToggles[item.key]);
  const activeTotal = activeComponents.reduce((sum, item) => sum + Math.max(0, item.val), 0);
  const ranges = [
    ...(isCurrentMonth ? [{ label: "MTD", value: "MTD", title: "Dall'inizio del mese" }] : []),
    { label: "30G", value: 30, title: "Ultimi 30 giorni" },
    { label: "3M", value: 90, title: "Ultimi 3 mesi" },
    { label: "1Y", value: 365, title: "Ultimo anno" },
    { label: "TUTTO", value: "all", title: "Tutto lo storico" },
  ];
  const openPage = "-my-1 min-h-11 min-w-11 text-sm font-semibold text-accent-ink hover:underline";
  // crediti e scadenze sono sempre quelli di adesso, anche guardando un mese passato
  const aOggi = !isCurrentMonth && <span className="text-muted">, a oggi</span>;
  const dalGiorno = chiusuraMtd || seriePatrimonio[0]?.iso;

  const delMese = (filtri) => openMovimenti({ pmode: "mese", pMk: selMonth, ...filtri });
  const numero = (value, tipo, nome) => (
    <button type="button" onClick={() => delMese({ fTipo: tipo })} aria-label={`${eur(value)}, ${nome.toLowerCase()} del mese: apri i movimenti`} className="max-w-full text-left hover:underline"><CountEur value={value} /></button>
  );

  if (primoAvvio) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <PageHeader title="Riepilogo" />
        <Card className="p-4 sm:p-6">
          <h2 className="mb-1 font-display text-lg text-ink">Per cominciare</h2>
          <p className="mb-6 text-sm text-muted">Due passi e puoi registrare il primo movimento.</p>
          <PrimiPassi data={data} update={update} />
          <p className="mt-6 text-sm text-muted">Hai già uno storico? <button type="button" onClick={() => setPage("impostazioni")} className={openPage}>Importalo dalle Impostazioni</button></p>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <PageHeader title="Riepilogo" wide>
        <MonthNavigator value={selMonth} onChange={setSelMonth} max={monthKey(new Date())} minYear={firstYear(txs)} />
      </PageHeader>

      <Card className="p-4 sm:p-6 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-1">
              <h2 className="font-display text-lg text-ink">
                {isCurrentMonth ? "Patrimonio" : `Patrimonio a ${labelMkShort(selMonth)}`}
              </h2>
              {/* aggiorna solo sul mese in corso e se ci sono investimenti */}
              {isCurrentMonth && pf.aperte?.length > 0 && (
                <button
                  type="button"
                  onClick={() => forceUpdateQuotes()}
                  disabled={isUpdatingQuotes}
                  aria-label="Aggiorna quotazioni investimenti"
                  title="Aggiorna quotazioni investimenti"
                  className="grid h-11 w-11 -my-3 place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink"
                >
                  <RefreshCw className={`h-4 w-4 ${isUpdatingQuotes ? "animate-spin" : ""}`} aria-hidden="true" />
                </button>
              )}
            </div>

            <CountEur value={patrimonioVisualizzato} cls="mt-2 block break-words font-display text-[2.375rem] sm:text-5xl leading-none text-ink tabular-nums" />

            <p className={`mt-2 flex items-center gap-2 text-sm font-semibold tabular-nums ${!deltaPatrimonio ? "text-muted" : deltaPatrimonio > 0 ? "text-up" : "text-down"}`}>
              {deltaPatrimonio > 0 && <TrendingUp className="h-4 w-4" aria-hidden="true" />}
              {deltaPatrimonio < 0 && <TrendingDown className="h-4 w-4" aria-hidden="true" />}
              {deltaPatrimonio ? `${deltaPatrimonio > 0 ? "+" : "−"}${eur(Math.abs(deltaPatrimonio))}` : "Nessuna variazione"}
              <span className="font-normal text-muted">{dalGiorno ? `dal ${new Date(`${dalGiorno}T00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short", ...(dalGiorno.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) })}` : ""}</span>
            </p>

            {isCurrentMonth && patrimonioToggles.investimenti && oldPricesDate(pf.aperte || [], today) && (
              <p className="mt-1 text-xs text-warn">Investimenti ai prezzi del {fmtDate(oldPricesDate(pf.aperte || [], today))}</p>
            )}

            <Meter
              className="h-3 mt-6"
              label="Composizione del patrimonio"
              segments={activeComponents.map((item) => ({ key: item.key, value: item.val, color: item.color }))}
            />

            <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(8.75rem,1fr))] md:grid-cols-1 gap-x-3">
              {patrimonioComponents.map((item) => {
                const active = patrimonioToggles[item.key];
                const pct = active && activeTotal > 0 ? Math.round((Math.max(0, item.val) / activeTotal) * 100) : null;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePatrimonio(item.key)}
                    className="flex min-h-12 w-full items-center gap-2 rounded-xl px-1 py-1 text-left hover:bg-field-muted"
                  >
                    <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 text-page" style={{ borderColor: active ? tinted(item.color) : "var(--edge)", background: active ? tinted(item.color) : "transparent" }}>
                      {active && <Check className="h-4 w-4" strokeWidth={3} />}
                    </span>
                    {/* sul telefono su due righe, così le quattro voci stanno in due file */}
                    <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-2">
                      <span className={`min-w-0 flex-1 text-sm md:text-body ${active ? "text-ink" : "text-muted"}`}>{item.label}<CountPct value={pct} cls="ml-2 text-xs tabular-nums text-muted" /></span>
                      <span className={`shrink-0 text-body font-semibold tabular-nums ${active ? "text-ink" : "text-muted"}`}>{eur(item.val)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 flex min-w-0 flex-col gap-3 border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <Segmented label="Periodo del grafico" className="max-md:w-full max-md:[&>button]:flex-1 lg:ml-auto lg:max-xl:[&>button]:min-w-11 lg:max-xl:[&>button]:px-3" options={ranges} value={chartRange} onChange={setChartRange} />

            {activeComponents.length === 0 ? (
              <div className="h-60 md:h-72 flex flex-col items-center justify-center rounded-xl border border-dashed border-edge p-6 text-center">
                <p className="font-display text-ink">Nessun dato da mostrare</p>
                <p className="mt-1 max-w-xs text-sm text-muted">Scegli almeno una voce tra Liquidità, Investimenti, TFR e Crediti.</p>
              </div>
            ) : (() => {
              // solo su tutto lo storico l'asse parte da zero; altrove lo adatta ai dati, con tacche tonde
              const daZero = chartRange === "all";

              // se quasi non si muove l'asse si allarga, altrimenti le tacche mostrano i centesimi
              const valori = seriePatrimonio.map((p) => p.valore);
              const [min, max] = [Math.min(...valori), Math.max(...valori)];
              const margine = max - min < Math.abs(max) * 0.01 ? Math.abs(max) * 0.05 : 0;

              const primo = seriePatrimonio[0]?.iso;
              const dataAsse = axisDate(primo, seriePatrimonio.at(-1)?.iso);

              return (
                <div className="h-48 md:h-72 w-full lg:h-auto lg:min-h-72 lg:flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart aria-label="Andamento del patrimonio" data={seriePatrimonio} margin={{ top: 6, right: 8, left: 7, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={GRID} />
                      <XAxis dataKey="iso" {...AXIS} minTickGap={40} tickFormatter={dataAsse} />
                      <YAxis {...AXIS_Y} width="auto" domain={[daZero ? 0 : margine ? min - margine : "auto", margine ? max + margine : "auto"]} />
                      <Tooltip content={<ChartTip titolo={fmtDate} />} />
                      {chiusuraMtd && primo < chiusuraMtd && (
                        <ReferenceLine x={chiusuraMtd} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: "inizio mese", position: "insideTopRight", fill: "var(--muted)", fontSize: 12 }} />
                      )}
                      {/* l'area si riempie solo se l'asse parte da zero: altrimenti un +7% sembra un raddoppio */}
                      <Area type="linear" dataKey="valore" name="Patrimonio" stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent)" fillOpacity={daZero ? 0.12 : 0} animationDuration={600} activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              );
            })()}
          </div>
        </div>
      </Card>

      <div className="mb-4">
        <StatGroup
          items={[
            { label: "Entrate del mese", importo: cur.entrate, value: numero(cur.entrate, "entrata", "Entrate"), tone: "text-up" },
            { label: "Spese del mese", importo: cur.uscite, value: numero(cur.uscite, "spesa", "Spese"), tone: "text-down" },
            { label: "Risparmio", importo: cur.risparmio, tone: cur.risparmio >= 0 ? "text-ink" : "text-down" },
            { label: "Investito nel mese", importo: cur.inv },
          ]}
        />
      </div>

      <div className="mb-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-6 min-w-0">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg text-ink">Crediti da ricevere{aOggi}</h2>
            <button type="button" onClick={() => setPage("crediti")} className={openPage}>Apri</button>
          </div>
          <Dato value={eur(creditsDue)}>{persone > 0 && `da ${persone} ${persone === 1 ? "persona" : "persone"}`}</Dato>
          <div className="mt-2 divide-y divide-line">
            {openCredits.slice(0, 4).map((credit) => (
              <ListRow
                key={credit.id}
                onClick={() => setPage("crediti")}
                title={credit.persona}
                meta={<span className="truncate">{credit.descrizione || "Credito aperto"}{credit.scadenza ? ` · entro ${fmtDate(credit.scadenza)}` : ""}</span>}
                trailing={<span className="shrink-0 text-body font-semibold text-ink tabular-nums">{eur(credit.importo - credit.riscosso)}</span>}
              />
            ))}
            {openCredits.length === 0 && <p className="pt-2 text-sm text-muted">Non hai crediti aperti.</p>}
            {openCredits.length > 4 && <button type="button" onClick={() => setPage("crediti")} className={openPage}>Vedi tutti i {openCredits.length} crediti</button>}
          </div>
        </Card>

        <Card className="p-4 sm:p-6 min-w-0">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg text-ink">Pagamenti in scadenza{aOggi}</h2>
            <button type="button" onClick={() => setPage("ricorrenti")} className={openPage}>Apri</button>
          </div>
          <Dato value={eur(inScadenza.reduce((sum, payment) => sum + payment.importo * payment.volte, 0))}>da pagare entro 30 giorni</Dato>
          <div className="mt-2 divide-y divide-line">
            {inScadenza.slice(0, 4).map((payment) => (
              <ListRow
                key={payment.id}
                onClick={() => setPage("ricorrenti")}
                title={payment.nome}
                meta={<span className={payment.prossimaData < today ? "text-down" : ""}>{fmtDate(payment.prossimaData)} · {dueLabel(payment.prossimaData, today)}{payment.volte > 1 ? ` · ${payment.volte} volte in 30 giorni` : ""}</span>}
                trailing={<span className="shrink-0 text-body font-semibold text-ink tabular-nums">{eur(payment.importo)}</span>}
              />
            ))}
            {inScadenza.length === 0 && <p className="pt-2 text-sm text-muted">Nessun pagamento in scadenza nei prossimi 30 giorni.</p>}
            {inScadenza.length > 4 && <button type="button" onClick={() => setPage("ricorrenti")} className={openPage}>Vedi tutti i {inScadenza.length} pagamenti</button>}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3 p-4 sm:p-6 min-w-0">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg text-ink">Movimenti del mese</h2>
            <button type="button" onClick={() => delMese()} className={openPage}>Apri</button>
          </div>
          {cur.mt.length > 0 && <Dato value={eur(dailyAverage(cur.uscite, selMonth, today))}>di spesa media al giorno</Dato>}
          <div className="mt-2 divide-y divide-line">
            {recenti.map((t) => (
              <TxRow key={t.id} t={t} c={catById[t.categoria]} conto={accById[t.conto]} contoDest={accById[t.contoDest]} onEdit={setTxModal} importo={eur(t.importo)} giorno={fmtDate(t.data).slice(0, -5)} />
            ))}
            {cur.mt.length > recenti.length && <button type="button" onClick={() => delMese()} className={openPage}>Vedi tutti i {cur.mt.length} movimenti</button>}
          </div>
          {cur.mt.length === 0 && (
            <div className="text-center">
              <EmptyState text={`Nessun movimento a ${labelMk(selMonth).toLowerCase()}.`} />
              <BtnGhost onClick={() => setTxModal({})}>Nuovo movimento</BtnGhost>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2 p-4 sm:p-6 min-w-0">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg text-ink">Budget del mese</h2>
            <button type="button" onClick={() => setPage("budget")} className={openPage}>Apri</button>
          </div>
          {budget.righe.length > 0 && (
            <Dato value={eur(Math.abs(budget.totale - budget.speso))} tone={budgetOltre ? "text-down" : "text-ink"}>
              {budgetOltre ? "oltre il limite di" : "rimasti su"} {eur(budget.totale)}
            </Dato>
          )}
          <div className="mt-2 divide-y divide-line">
            {vicini.map(({ key, categoryId, subcategory, limite, speso }) => {
              const category = catById[categoryId];
              const over = speso > limite;
              const color = over ? "var(--down)" : speso > limite * 0.8 ? "var(--warn)" : (category?.colore || "var(--muted)");
              const name = `${category?.nome || categoryId}${subcategory ? ` › ${subcategory}` : ""}`;

              return (
                <div key={key} className="rounded-xl py-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                    <span className="flex min-w-0 items-center gap-2 text-body text-ink">
                      <Dot color={color} />
                      <span className="min-w-0 break-words">{name}</span>
                    </span>
                    <span className={`ml-auto shrink-0 text-sm font-semibold tabular-nums ${over ? "text-down" : "text-ink"}`}>
                      {over ? `sforato di ${eur(speso - limite)}` : `restano ${eur(limite - speso)}`}
                    </span>
                  </div>
                  <Meter label={`Budget ${name}`} max={limite} segments={[{ key: "speso", value: speso, color }]} />
                  <button type="button" onClick={() => delMese({ fCat: categoryId, fTipo: "spesa", fSub: subcategory })} aria-label={`Speso ${eur(speso)} su ${eur(limite)}: movimenti di ${name}`} className={`-mb-3 min-h-8 text-left text-xs hover:underline ${over ? "text-down" : "text-muted"}`}>
                    Speso {eur(speso)} su {eur(limite)}
                  </button>
                </div>
              );
            })}
            {budget.righe.length > vicini.length && <button type="button" onClick={() => setPage("budget")} className={openPage}>Vedi tutti i {budget.righe.length} budget</button>}
          </div>
          {budget.righe.length === 0 && (
            <div className="text-center">
              <EmptyState text="Nessun budget impostato." />
              <BtnGhost onClick={() => setPage("budget")}>Imposta un budget</BtnGhost>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
