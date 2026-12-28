import { useState, useMemo, useEffect, useCallback } from "react";
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { axisDate, eur, firstYear, fmtDate, monthKey, todayISO, addMonthsMk, labelMk, labelMkShort, parseBudgetKey } from "../utils/helpers";
import { countsFrom, applyQuotes, mtdWindow } from "../utils/finance";
import { Card } from "../components/ui/Card";
import { ChartTip } from "../components/charts/ChartTip";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { usePortfolio } from "../hooks/usePortfolio";
import { useCarrieraStats } from "../hooks/useCarriera";
import { marketData } from "../services/markets";
import { MonthNavigator } from "../components/shared/MonthNavigator";
import { CountEur, EmptyState } from "../components/ui/Typography";
import { TxList } from "../components/shared/TxList";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { Meter } from "../components/ui/Meter";
import { StatGroup } from "../components/ui/StatGroup";
import { Dot, ListRow } from "../components/ui/ListRow";
import { AXIS } from "../components/charts/chartTheme";

export function Dashboard({ patrimonio, isCurrentMonth, selMonth, setSelMonth, cur, series, chartRange, setChartRange, txs, catById, accById, data, update, setTxModal, setPage }) {
  const budgetEntries = Object.entries(data.budgets || {});
  const monthTxs = useMemo(() => txs.filter((t) => monthKey(t.data) === selMonth).slice(0, 6), [txs, selMonth]);
  const openCredits = useMemo(
    () => (data.credits || [])
      .filter((credit) => credit.importo > credit.riscosso)
      .sort((a, b) => (a.scadenza || "9999-12-31").localeCompare(b.scadenza || "9999-12-31")),
    [data.credits]
  );
  const creditsDue = openCredits.reduce((sum, credit) => sum + credit.importo - credit.riscosso, 0);
  const monthRecurring = useMemo(
    () => (data.recurringPayments || [])
      .filter((payment) => payment.attivo && payment.prossimaData?.slice(0, 7) === selMonth)
      .sort((a, b) => a.prossimaData.localeCompare(b.prossimaData)),
    [data.recurringPayments, selMonth]
  );

  /* La Dashboard può mostrare qualsiasi combinazione delle componenti patrimoniali. */
  const savedToggles = data.settings?.patrimonioToggles || {};
  const [patrimonioToggles, setPatrimonioToggles] = useState({
    liquidi: savedToggles.liquidi ?? true,
    investimenti: savedToggles.investimenti ?? true,
    tfr: savedToggles.tfr ?? false,
    crediti: savedToggles.crediti ?? false,
  });

  useEffect(() => {
    setChartRange(isCurrentMonth ? "MTD" : 30);
  }, [selMonth, isCurrentMonth, setChartRange]);

  useEffect(() => {
    const next = {
      liquidi: savedToggles.liquidi ?? true,
      investimenti: savedToggles.investimenti ?? true,
      tfr: savedToggles.tfr ?? false,
      crediti: savedToggles.crediti ?? false,
    };
    if (
      next.liquidi !== patrimonioToggles.liquidi ||
      next.investimenti !== patrimonioToggles.investimenti ||
      next.tfr !== patrimonioToggles.tfr ||
      next.crediti !== patrimonioToggles.crediti
    ) {
      const timer = setTimeout(() => setPatrimonioToggles(next), 0);
      return () => clearTimeout(timer);
    }
  }, [
    savedToggles.liquidi, 
    savedToggles.investimenti, 
    savedToggles.tfr, 
    savedToggles.crediti,
    patrimonioToggles.liquidi, 
    patrimonioToggles.investimenti, 
    patrimonioToggles.tfr,
    patrimonioToggles.crediti
  ]);

  const pf = usePortfolio(data.assets || [], data.trades || [], data.quotes || {}, data.portfolioSnapshots || []);
  const [isUpdatingQuotes, setIsUpdatingQuotes] = useState(false);

  /* Funzione per aggiornare le quotazioni, usata all'avvio e al click */
  const forceUpdateQuotes = useCallback(async (assets = pf.aperte) => {
    if (!assets || assets.length === 0 || isUpdatingQuotes) return;
    setIsUpdatingQuotes(true);

    let ciSonoAggiornamenti = false;
    const nuoviDati = {};

    for (const a of assets) {
      try {
        const q = await marketData.quote(a, { forza: true });
        nuoviDati[a.id] = {
          prezzo: q.prezzo,
          varGiorno: q.variazione,
          valuta: q.valuta || a.valuta,
          fonte: q.fonte,
          ts: new Date().toISOString()
        };
        ciSonoAggiornamenti = true;
      } catch {
        // Ignoriamo gli errori silenziosamente sulla Dashboard
      }
    }

    if (ciSonoAggiornamenti) {
      update((d) => applyQuotes(d, nuoviDati, todayISO()));
    }
    
    setIsUpdatingQuotes(false);
  }, [pf.aperte, isUpdatingQuotes, update]);

  // All'apertura aggiorna solo le quotazioni più vecchie di 15 minuti: ogni richiesta finisce anche sul cloud
  useEffect(() => {
    const stale = (pf.aperte || []).filter((a) => !(Date.now() - Date.parse(data.quotes?.[a.id]?.ts) < 15 * 60000));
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
    return date === today ? sum + remaining : sum;
  }, 0), [data.credits, creditMovementDates, today]);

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
    setPatrimonioToggles(next);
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
    { key: "liquidi", label: "Liquidità", val: componentValues.liquidi || 0, color: "var(--muted)" },
    { key: "investimenti", label: "Investimenti", val: componentValues.investimenti || 0, color: "var(--accent)" },
    { key: "tfr", label: "TFR", val: componentValues.tfr || 0, color: "var(--ink)" },
    { key: "crediti", label: "Crediti", val: componentValues.crediti || 0, color: "var(--warn)" },
  ];
  const activeComponents = patrimonioComponents.filter((item) => patrimonioToggles[item.key]);
  const activeTotal = activeComponents.reduce((sum, item) => sum + Math.max(0, item.val), 0);
  const ranges = [
    ...(isCurrentMonth ? [{ label: "MTD", value: "MTD" }] : []),
    { label: "1M", value: 30 },
    { label: "3M", value: 90 },
    { label: "1A", value: 365 },
    { label: "Tutto", value: "all" },
  ];
  const openPage = "-my-1 min-h-11 text-sm font-semibold text-accent-ink hover:underline";

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <PageHeader title="Riepilogo" wide>
        <MonthNavigator value={selMonth} onChange={setSelMonth} max={monthKey(new Date())} minYear={firstYear(txs)} />
      </PageHeader>

      <Card className="p-5 sm:p-6 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-1">
              <h2 className="text-sm text-muted">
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

            <CountEur value={patrimonioVisualizzato} cls="mt-1 block font-display text-[2.375rem] sm:text-5xl leading-none text-ink tabular-nums" />

            <p className={`mt-2 flex items-center gap-1.5 text-sm font-semibold tabular-nums ${deltaPatrimonio >= 0 ? "text-up" : "text-down"}`}>
              {deltaPatrimonio >= 0 ? <TrendingUp className="h-4 w-4" aria-hidden="true" /> : <TrendingDown className="h-4 w-4" aria-hidden="true" />}
              {deltaPatrimonio >= 0 ? "+" : "−"}{eur(Math.abs(deltaPatrimonio))}
              <span className="font-normal text-muted">nel periodo del grafico</span>
            </p>

            <Meter
              className="h-3 mt-5"
              label="Composizione del patrimonio"
              segments={activeComponents.map((item) => ({ key: item.key, value: item.val, color: item.color }))}
            />

            <div className="mt-3 grid grid-cols-1 sm:max-md:grid-cols-2 gap-x-6">
              {patrimonioComponents.map((item) => {
                const active = patrimonioToggles[item.key];
                const pct = active && activeTotal > 0 ? Math.round((Math.max(0, item.val) / activeTotal) * 100) : null;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePatrimonio(item.key)}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-1 text-left hover:bg-field-muted"
                  >
                    <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border-2" style={{ borderColor: active ? item.color : "var(--edge)", background: active ? item.color : "transparent" }} />
                    <span className={`min-w-0 flex-1 truncate text-[15px] ${active ? "text-ink" : "text-muted"}`}>{item.label}</span>
                    {pct != null && <span className="text-xs tabular-nums text-muted">{pct}%</span>}
                    <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${active ? "text-ink" : "text-muted"}`}>{eur(item.val)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 flex min-w-0 flex-col gap-3 border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <Segmented label="Periodo del grafico" className="lg:ml-auto" options={ranges} value={chartRange} onChange={setChartRange} />

            {activeComponents.length === 0 ? (
              <div className="h-60 md:h-72 flex flex-col items-center justify-center rounded-[10px] border border-dashed border-edge p-6 text-center">
                <p className="font-display text-ink">Nessun dato da mostrare</p>
                <p className="mt-1 max-w-xs text-sm text-muted">Scegli almeno una voce tra Liquidità, Investimenti, TFR e Crediti.</p>
              </div>
            ) : (() => {
              const vals = seriePatrimonio.map((p) => p.valore).filter((v) => v != null);
              const dataMin = vals.length ? Math.min(...vals) : 0;
              const dataMax = vals.length ? Math.max(...vals) : 0;
              const TICK = 250;
              const yMin = chartRange === "all" ? 0 : Math.floor(Math.max(0, dataMin - 100) / TICK) * TICK;
              const yMaxRaw = Math.ceil((dataMax + 100) / TICK) * TICK;
              // step tra i tick: multiplo di 250 che divide l'intervallo in 4 parti uguali
              const tickStep = Math.max(TICK, Math.ceil(((yMaxRaw - yMin) / 4) / TICK) * TICK);
              const yTicks = [0, 1, 2, 3, 4].map((i) => yMin + i * tickStep);
              const yMax = yTicks[4]; // domain superiore = ultimo tick
              const short = (v) => v.toLocaleString("it-IT", { maximumFractionDigits: 2 });
              const fmtY = (v) => (v >= 1000000 ? `${short(v / 1000000)} M` : v >= 1000 ? `${short(v / 1000)}k` : String(Math.round(v)));

              const primo = seriePatrimonio[0]?.iso;
              const dataAsse = axisDate(primo, seriePatrimonio.at(-1)?.iso);

              return (
                <div className="h-60 md:h-72 w-full lg:h-auto lg:min-h-72 lg:flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={seriePatrimonio} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                      <XAxis dataKey="iso" {...AXIS} minTickGap={40} tickFormatter={dataAsse} />
                      <YAxis {...AXIS} width={52} domain={[yMin, yMax]} ticks={yTicks} tickFormatter={fmtY} />
                      <Tooltip content={<ChartTip titolo={fmtDate} />} />
                      {chiusuraMtd && primo < chiusuraMtd && (
                        <ReferenceLine x={chiusuraMtd} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: "inizio mese", position: "insideTopRight", fill: "var(--muted)", fontSize: 12 }} />
                      )}
                      <Area type="monotone" dataKey="valore" name="Patrimonio" stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent)" fillOpacity={0.12} animationDuration={600} activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              );
            })()}
          </div>
        </div>
      </Card>

      <div className="mb-6">
        <StatGroup
          items={[
            { label: "Entrate del mese", value: <CountEur value={cur.entrate} />, tone: "text-up" },
            { label: "Uscite del mese", value: <CountEur value={cur.uscite} />, tone: "text-down" },
            { label: "Risparmio", value: <CountEur value={cur.risparmio} />, tone: cur.risparmio >= 0 ? "text-ink" : "text-down" },
            { label: "Investito nel mese", value: <CountEur value={cur.inv} /> },
          ]}
        />
      </div>

      <section className="mb-4" aria-label={`Crediti e pagamenti ricorrenti di ${labelMk(selMonth)}`}>
        <h2 className="mb-3 font-display text-lg text-ink">Da tenere d’occhio</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm text-muted">Crediti da ricevere</h3>
                <p className="mt-1 font-display text-2xl text-ink tabular-nums">{eur(creditsDue)}</p>
              </div>
              <button type="button" onClick={() => setPage("crediti")} className={openPage}>Apri</button>
            </div>
            <div className="mt-2 divide-y divide-line">
              {openCredits.slice(0, 4).map((credit) => (
                <ListRow
                  key={credit.id}
                  onClick={() => setPage("crediti")}
                  title={credit.persona}
                  meta={<span className="truncate">{credit.descrizione || "Credito aperto"}{credit.scadenza ? ` · entro ${fmtDate(credit.scadenza)}` : ""}</span>}
                  trailing={<span className="shrink-0 text-[15px] font-semibold text-ink tabular-nums">{eur(credit.importo - credit.riscosso)}</span>}
                />
              ))}
              {openCredits.length === 0 && <p className="pt-2 text-sm text-muted">Non hai crediti aperti.</p>}
              {openCredits.length > 4 && <button type="button" onClick={() => setPage("crediti")} className={openPage}>Vedi tutti i {openCredits.length} crediti</button>}
            </div>
          </Card>

          <Card className="p-5 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm text-muted">Pagamenti ricorrenti in scadenza</h3>
                <p className="mt-1 font-display text-2xl text-ink">{monthRecurring.length} <span className="font-sans text-sm font-normal text-muted">{monthRecurring.length === 1 ? "pagamento" : "pagamenti"}</span></p>
              </div>
              <button type="button" onClick={() => setPage("ricorrenti")} className={openPage}>Apri</button>
            </div>
            <div className="mt-2 divide-y divide-line">
              {monthRecurring.slice(0, 4).map((payment) => (
                <ListRow
                  key={payment.id}
                  onClick={() => setPage("ricorrenti")}
                  title={payment.nome}
                  meta={<span>{fmtDate(payment.prossimaData)}</span>}
                  trailing={<span className="shrink-0 text-[15px] font-semibold text-ink tabular-nums">{eur(payment.importo)}</span>}
                />
              ))}
              {monthRecurring.length === 0 && <p className="pt-2 text-sm text-muted">Nessun pagamento in scadenza questo mese.</p>}
              {monthRecurring.length > 4 && <button type="button" onClick={() => setPage("ricorrenti")} className={openPage}>Vedi tutti i {monthRecurring.length} pagamenti</button>}
            </div>
          </Card>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3 p-5 min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg text-ink">Movimenti del mese</h2>
            <button type="button" onClick={() => setPage("movimenti")} className={openPage}>Vedi tutti</button>
          </div>
          <TxList txs={monthTxs} catById={catById} accById={accById} onEdit={setTxModal} />
          {monthTxs.length === 0 && <EmptyState text={`Nessun movimento a ${labelMk(selMonth).toLowerCase()}. Tocca + per registrarne uno.`} />}
        </Card>

        <Card className="lg:col-span-2 p-5 min-w-0">
          <h2 className="mb-1 font-display text-lg text-ink">Budget del mese</h2>
          <div className="divide-y divide-line">
            {budgetEntries.map(([categoryId, limit]) => {
              const { categoryId: parentCategoryId, subcategory } = parseBudgetKey(categoryId);
              const budget = Number(limit) || 0;
              const spent = cur.mt
                .filter((t) => t.tipo === "spesa" && t.categoria === parentCategoryId && (!subcategory || t.sottocategoria === subcategory))
                .reduce((sum, t) => sum + t.importo, 0);
              const category = catById[parentCategoryId];
              const over = spent > budget;
              const color = over ? "var(--down)" : spent > budget * 0.8 ? "var(--warn)" : (category?.colore || "var(--accent)");
              const name = `${category?.nome || parentCategoryId}${subcategory ? ` › ${subcategory}` : ""}`;

              return (
                <div key={categoryId} className="py-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                    <span className="flex min-w-0 items-center gap-2 text-[15px] text-ink">
                      {category?.icona ? <span aria-hidden="true">{category.icona}</span> : <Dot color={color} />}
                      <span className="min-w-0 break-words">{name}</span>
                    </span>
                    <span className={`ml-auto shrink-0 text-sm font-semibold tabular-nums ${over ? "text-down" : "text-ink"}`}>
                      {over ? `sforato di ${eur(spent - budget)}` : `restano ${eur(budget - spent)}`}
                    </span>
                  </div>
                  <Meter label={`Budget ${name}`} max={budget} segments={[{ key: "speso", value: spent, color }]} />
                  <p className={`mt-1.5 text-xs ${over ? "text-down" : "text-muted"}`}>
                    Speso {eur(spent)} su {eur(budget)}
                  </p>
                </div>
              );
            })}
          </div>
          {budgetEntries.length === 0 && <EmptyState text="Nessun budget impostato." />}
        </Card>
      </div>
    </div>
  );
}
