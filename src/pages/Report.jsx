import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Flame, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { addMonthsMk, endOfMonthIso, eur, firstYear, labelMk, labelMkShort, mkOf, monthKey, parseMk, pct, todayISO } from "../utils/helpers";
import { dailyAverage, isExpense, netWorthAt } from "../utils/finance";
import { MESI, VIEW_PERIOD_KEY } from "../config/constants";
import { storage } from "../services/storage";
import { Card } from "../components/ui/Card";
import { BtnGhost } from "../components/ui/Buttons";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { PeriodStepper } from "../components/ui/PeriodStepper";
import { StatGroup } from "../components/ui/StatGroup";
import { AXIS, CURSOR, GRID, tinted, AXIS_Y } from "../components/charts/chartTheme";
import { MonthNavigator } from "../components/shared/MonthNavigator";
import { ChartTip } from "../components/charts/ChartTip";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "../components/ui/Typography";

const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export function Report({ txs, catById, monthStats, data, setTxModal, openMovimenti }) {
  const [showTr, setShowTr] = useState(false);
  const nowMk = monthKey(new Date());
  const curYear = new Date().getFullYear();

  /* ---- filtro periodo: mese / anno / intervallo ---- */
  const [saved] = useState(() => {
    try {
      return JSON.parse(storage.peek(VIEW_PERIOD_KEY)) || {};
    } catch {
      return {};
    }
  });
  const [mode, setMode] = useState(saved.mode || "mese");
  const [pMk, setPMk] = useState(saved.pMk <= nowMk ? saved.pMk : nowMk);
  const [pYear, setPYear] = useState(saved.pYear || curYear);
  const [pFrom, setPFrom] = useState(saved.pFrom || mkOf(curYear, 0));
  const [pTo, setPTo] = useState(saved.pTo || nowMk);
  const [compare, setCompare] = useState(false);
  const [giorno, setGiorno] = useState(null); // giorno toccato nel calendario
  const year = pYear;
  const minYear = useMemo(() => firstYear(txs), [txs]);
  // si sfogliano solo anni con qualcosa dentro
  const maxYear = useMemo(() => txs.reduce((max, t) => Math.max(max, Number(t.data.slice(0, 4))), curYear), [txs, curYear]);

  /* memorizza l'ultimo periodo del report, su questo dispositivo */
  useEffect(() => {
    storage.set(VIEW_PERIOD_KEY, JSON.stringify({ mode, pMk, pYear, pFrom, pTo })).catch(() => {});
  }, [mode, pMk, pYear, pFrom, pTo]);

  /* mesi del periodo selezionato */
  const periodMonths = useMemo(() => {
    if (mode === "mese") return [pMk];
    if (mode === "anno") return MESI.map((_, m) => mkOf(pYear, m));
    let a = pFrom, b = pTo;
    if (a > b) [a, b] = [b, a];
    const out = [];
    let mk = a;
    while (mk <= b) { out.push(mk); mk = addMonthsMk(mk, 1); }
    return out;
  }, [mode, pMk, pYear, pFrom, pTo]);
  const periodSet = useMemo(() => new Set(periodMonths), [periodMonths]);
  const periodEndIso = endOfMonthIso(periodMonths[periodMonths.length - 1]);
  const periodLabel = mode === "mese" ? labelMk(pMk) : mode === "anno" ? `Anno ${pYear}` : `${labelMk(periodMonths[0])} - ${labelMk(periodMonths[periodMonths.length - 1])}`;

  // gli stessi filtri di periodo di Movimenti, per aprirli da un numero
  const periodo = mode === "mese" ? { pmode: mode, pMk } : mode === "anno" ? { pmode: mode, pYear } : { pmode: mode, pFrom, pTo };

  /* patrimonio a una certa data */
  const patAt = useCallback((iso) => {
    const today = todayISO();
    return netWorthAt(data?.accounts || [], txs, iso < today ? iso : today);
  }, [data, txs]);

  /* statistiche aggregate del periodo */
  const pStats = useMemo(() => {
    const per = periodMonths.map((mk) => ({ mk, ...monthStats(mk) }));
    const entrate = per.reduce((s, x) => s + x.entrate, 0);
    const uscite = per.reduce((s, x) => s + x.uscite, 0);
    const inv = per.reduce((s, x) => s + x.inv, 0);
    return { per, entrate, uscite, inv, risparmio: entrate - uscite - inv };
  }, [periodMonths, monthStats]);

  /* barre mensili del periodo */
  const barsData = useMemo(() => pStats.per.map((x) => {
    const trasf = txs.filter((t) => t.tipo === "trasferimento" && monthKey(t.data) === x.mk).reduce((s, t) => s + t.importo, 0);
    return { mese: periodMonths.length > 12 ? labelMkShort(x.mk) : MESI[parseMk(x.mk).m] + (mode === "intervallo" ? " " + String(parseMk(x.mk).y).slice(2) : ""), Entrate: x.entrate, Uscite: x.uscite, Trasferiti: trasf };
  }), [pStats, txs, periodMonths, mode]);

  /* donut categorie del periodo */
  const donut = useMemo(() => {
    const m = {};
    txs.filter((t) => isExpense(t, catById) && periodSet.has(monthKey(t.data))).forEach((t) => (m[t.categoria] = (m[t.categoria] || 0) + t.importo));
    const tutte = Object.entries(m).map(([k, v]) => ({ id: catById[k]?.id, name: catById[k]?.nome || "Senza categoria", value: v, fill: catById[k]?.colore || "var(--muted)" })).sort((a, b) => b.value - a.value);
    // le voci minori si sommano: il totale della ciambella resta quello di "Spese"
    const resto = tutte.slice(7).reduce((s, x) => s + x.value, 0);
    return resto ? [...tutte.slice(0, 7), { name: "Altro", value: resto, fill: "var(--muted)" }] : tutte;
  }, [txs, catById, periodSet]);

  /* heatmap giorno per giorno (solo modalità mese) */
  const heat = useMemo(() => {
    if (mode !== "mese") return null;
    const { y, m } = parseMk(pMk);
    const daysIn = new Date(y, m + 1, 0).getDate();
    const arr = Array.from({ length: daysIn }, (_, i) => ({ d: i + 1, v: 0 }));
    txs.filter((t) => isExpense(t, catById) && monthKey(t.data) === pMk).forEach((t) => { arr[new Date(t.data + "T12:00:00").getDate() - 1].v += t.importo; });
    const max = Math.max(0, ...arr.map((x) => x.v));
    const vuoti = (new Date(y, m, 1).getDay() + 6) % 7; // caselle prima del primo lunedì utile
    return { arr, max, vuoti };
  }, [txs, catById, mode, pMk]);

  /* confronto stesso mese anno precedente (modalità mese) */
  const yoy = useMemo(() => {
    if (mode !== "mese") return null;
    const { y, m } = parseMk(pMk);
    const prevMk = mkOf(y - 1, m);
    // un mese a metà si confronta con gli stessi giorni, non con un mese intero
    const parziale = pMk === nowMk;
    const oggi = todayISO().slice(8);
    const somma = (mk) => txs.reduce((s, t) => {
      if (monthKey(t.data) !== mk || (parziale && t.data.slice(8) > oggi)) return s;
      if (t.tipo === "entrata") s.entrate += t.importo;
      else if (isExpense(t, catById)) s.uscite += t.importo;
      return s;
    }, { entrate: 0, uscite: 0 });
    const a = somma(pMk), b = somma(prevMk);
    if (b.entrate === 0 && b.uscite === 0) return null;
    return { prevMk, parziale, dSpese: a.uscite - b.uscite, pctSpese: b.uscite > 0 ? ((a.uscite - b.uscite) / b.uscite) * 100 : null, dEntrate: a.entrate - b.entrate };
  }, [mode, pMk, nowMk, txs, catById]);

  /* ---- sezione annuale, solo nella scheda Anno ---- */
  const annual = useMemo(() => {
    const now = new Date();
    const upTo = year === now.getFullYear() ? now.getMonth() : 11;
    const rows = MESI.map((label, m) => {
      const s = monthStats(mkOf(year, m));
      return { m, mese: label, Entrate: s.entrate, Spese: s.uscite, Investimenti: s.inv, Risparmio: s.risparmio, futuro: year === now.getFullYear() && m > upTo };
    });
    const attivi = rows.filter((r) => !r.futuro);
    const totSpese = attivi.reduce((s, r) => s + r.Spese, 0);
    const totEntrate = attivi.reduce((s, r) => s + r.Entrate, 0);
    const totInv = attivi.reduce((s, r) => s + r.Investimenti, 0);
    const conDati = attivi.filter((r) => r.Spese > 0 || r.Entrate > 0);
    const maxSpesa = conDati.length ? conDati.reduce((a, b) => (b.Spese > a.Spese ? b : a)) : null;
    const maxRisp = conDati.length ? conDati.reduce((a, b) => (b.Risparmio > a.Risparmio ? b : a)) : null;
    const media = conDati.length ? totSpese / (upTo + 1) : 0;
    const spese = txs.filter((t) => isExpense(t, catById) && t.data.startsWith(String(year)));
    const byCatSum = {}, byCatCount = {};
    spese.forEach((t) => { byCatSum[t.categoria] = (byCatSum[t.categoria] || 0) + t.importo; byCatCount[t.categoria] = (byCatCount[t.categoria] || 0) + 1; });
    const topSum = Object.entries(byCatSum).sort((a, b) => b[1] - a[1])[0];
    const topCount = Object.entries(byCatCount).sort((a, b) => b[1] - a[1])[0];
    const patEnd = patAt(year === now.getFullYear() ? todayISO() : endOfMonthIso(mkOf(year, 11)));
    const patEndPrev = patAt(endOfMonthIso(mkOf(year - 1, 11)));
    return { rows, totSpese, totInv, totEntrate, media, maxSpesa, maxRisp, topSum, topCount, patEnd, patEndPrev };
  }, [year, monthStats, txs, patAt, catById]);

  const patSeries = useMemo(() => {
    const now = new Date();
    const patStart = patAt(endOfMonthIso(mkOf(year - 1, 11)));
    return MESI.map((label, m) => {
      const isFuture = year === now.getFullYear() && m > now.getMonth();
      const p = isFuture ? null : patAt(endOfMonthIso(mkOf(year, m)));
      const row = { mese: label, [String(year)]: p, Variazione: p == null ? null : Math.round(p - patStart) };
      if (compare) {
        const prevFuture = year - 1 === now.getFullYear() && m > now.getMonth();
        row[String(year - 1)] = prevFuture ? null : patAt(endOfMonthIso(mkOf(year - 1, m)));
      }
      return row;
    });
  }, [year, compare, patAt]);

  const crescita = annual.patEnd - annual.patEndPrev;
  const crescitaPct = annual.patEndPrev !== 0 ? (crescita / Math.abs(annual.patEndPrev)) * 100 : null;

  if (!txs.length) {
    return (
      <div className="mx-auto w-full max-w-[2400px]">
        <PageHeader title="Report" />
        <Card className="p-4 text-center">
          <EmptyState text="Il report si riempie con i movimenti: registra il primo." />
          <BtnGhost onClick={() => setTxModal({})} className="mb-2">Nuovo movimento</BtnGhost>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Report"
        tabs={<Segmented label="Periodo" value={mode} onChange={setMode} options={[{ value: "mese", label: "Mese" }, { value: "anno", label: "Anno" }, { value: "intervallo", label: "Intervallo" }]} />}
        secondary={
          mode === "mese" ? <MonthNavigator value={pMk} onChange={setPMk} max={nowMk} minYear={minYear} />
          : mode === "anno" ? (
            <PeriodStepper
              label={pYear}
              onPrev={() => setPYear((y) => Math.max(minYear, y - 1))}
              onNext={() => setPYear((y) => Math.min(maxYear, y + 1))}
              prevDisabled={pYear <= minYear}
              nextDisabled={pYear >= maxYear}
            />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div role="group" aria-label="Mese di inizio"><MonthNavigator compact value={pFrom} onChange={setPFrom} minYear={minYear} /></div>
              <div role="group" aria-label="Mese di fine"><MonthNavigator compact value={pTo} onChange={setPTo} minYear={minYear} /></div>
            </div>
          )
        }
      />

      {/* numeri del periodo */}
      <div className="mb-4">
        <StatGroup
          className="grid-cols-2 lg:grid-cols-5"
          items={[
            { label: "Entrate", value: eur(pStats.entrate), tone: "text-up" },
            { label: "Spese", value: eur(pStats.uscite), tone: "text-down" },
            { label: "Investito", value: eur(pStats.inv) },
            { label: "Risparmio", value: eur(pStats.risparmio), tone: pStats.risparmio >= 0 ? undefined : "text-down", hint: "entrate − spese − investito" },
            mode === "mese" ? { label: "Spesa media al giorno", value: eur(dailyAverage(pStats.uscite, pMk, todayISO())) }
            : mode === "anno" ? { label: "Spesa media al mese", value: eur(annual.media) }
            : { label: "Liquidità a fine periodo", value: eur(patAt(periodEndIso)) },
          ]}
        />
      </div>

      {yoy && (
        <Card className="mb-4 p-4 sm:p-6">
          <p className="text-body text-ink">
            Rispetto {yoy.parziale ? "agli stessi giorni di" : "a"} <b>{labelMk(yoy.prevMk).toLowerCase()}</b>: spese {yoy.dSpese >= 0 ? "aumentate" : "diminuite"} di <b className={yoy.dSpese >= 0 ? "text-down" : "text-up"}>{eur(Math.abs(yoy.dSpese))}</b>
            {yoy.pctSpese != null && <span className="text-muted"> ({yoy.dSpese >= 0 ? "+" : "−"}{pct(Math.abs(yoy.pctSpese), 0)})</span>}, entrate {yoy.dEntrate >= 0 ? "in crescita" : "in calo"} di <b className={yoy.dEntrate >= 0 ? "text-up" : "text-down"}>{eur(Math.abs(yoy.dEntrate))}</b>.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Card className="p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <h2 className="font-display text-lg text-ink">Entrate e spese, {periodLabel}</h2>
            <BtnGhost onClick={() => setShowTr((v) => !v)} aria-pressed={showTr} className={showTr ? "!border-accent !text-accent-ink" : ""}>
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />Trasferimenti
            </BtnGhost>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart aria-label="Entrate e spese per mese" data={barsData} barGap={4}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="mese" {...AXIS} minTickGap={12} />
                <YAxis {...AXIS_Y} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Entrate" fill="var(--up)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
                <Bar dataKey="Uscite" name="Spese" fill="var(--down)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
                {showTr && <Bar dataKey="Trasferiti" fill="var(--muted)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={700} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-up" />Entrate</span>
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-down" />Spese</span>
            {showTr && <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-muted" />Trasferimenti</span>}
          </div>
          <p className="text-xs text-muted mt-2">I trasferimenti tra conti sono spostamenti interni: non contano mai come entrate, spese, budget o risparmio.</p>
        </Card>
        <Card className="p-4 sm:p-6">
          <h2 className="mb-4 flex min-h-10 items-center font-display text-lg text-ink">Spese per categoria</h2>
          {donut.length === 0 ? (
            <div className="flex flex-col items-center justify-center sm:min-h-56">
              <EmptyState text="Nessuna spesa nel periodo." />
              <BtnGhost onClick={() => setTxModal({})}>Nuovo movimento</BtnGhost>
            </div>
          ) : (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="h-40 sm:h-56 w-full sm:w-1/2 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart aria-label="Spese per categoria">
                  <Pie data={donut} dataKey="value" innerRadius="52%" outerRadius="82%" paddingAngle={3} animationBegin={0} animationDuration={600}>
                    {donut.map((e, i) => <Cell key={i} fill={tinted(e.fill)} stroke="transparent" />)}
                  </Pie>
                  <Tooltip content={<ChartTip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-y-2 text-sm sm:max-h-72 sm:overflow-y-auto sm:pr-1">
              {donut.map((d) => {
                // "Altro" e le categorie eliminate non hanno un elenco da aprire
                const Riga = d.id ? "button" : "div";
                return (
                  <Riga key={d.name} {...(d.id && { type: "button", onClick: () => openMovimenti({ ...periodo, fCat: d.id, fTipo: "spesa" }) })} className={`flex min-w-0 items-center justify-between gap-2 rounded-xl text-left ${d.id ? "min-h-8 hover:bg-field-muted" : ""}`}>
                    <span className="flex min-w-0 items-center gap-2 text-ink"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tinted(d.fill) }} /><span className="truncate">{d.name}</span></span>
                    <span className="shrink-0 tabular-nums text-muted">{eur(d.value)}</span>
                  </Riga>
                );
              })}
            </div>
          </div>
          )}
        </Card>
      </div>
      {heat && (
        <Card className="p-4 sm:p-6 mb-4">
          <h2 className="mb-4 font-display text-lg text-ink">Spese giorno per giorno</h2>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {GIORNI.map((g) => <span key={g} aria-hidden="true" className="text-center text-xs text-muted">{g}</span>)}
            {heat.arr.map((x) => (
              <button type="button" key={x.d} onClick={() => setGiorno(x.d)} aria-pressed={giorno === x.d} title={`Giorno ${x.d}: ${eur(x.v)}`} className={`flex h-11 items-center justify-center rounded-xl text-xs text-ink lg:justify-between lg:px-3 ${giorno === x.d ? "ring-2 ring-accent" : ""}`} style={{ gridColumnStart: x.d === 1 ? heat.vuoti + 1 : undefined, background: x.v === 0 ? "var(--line)" : `color-mix(in srgb, var(--down) ${Math.round(18 + 37 * (x.v / heat.max))}%, transparent)` }}>{x.d}<span className="sr-only"> {labelMk(pMk)}: {eur(x.v)}</span>{x.v > 0 && <span aria-hidden="true" className="hidden tabular-nums lg:inline">{eur(x.v)}</span>}</button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted">
            <p aria-live="polite" className="tabular-nums">
              {giorno && giorno <= heat.arr.length ? <>Giorno {giorno}: <b className="text-ink">{eur(heat.arr[giorno - 1].v)}</b>{heat.arr[giorno - 1].v > 0 && <button type="button" onClick={() => openMovimenti({ ...periodo, q: `${String(giorno).padStart(2, "0")}/${pMk.slice(5, 7)}/${pMk.slice(0, 4)}` })} className="-my-1 ml-2 min-h-11 font-semibold text-accent-ink hover:underline">Vedi i movimenti</button>}</> : "Scegli un giorno per vedere quanto hai speso."}
            </p>
            {heat.max > 0 && (
              <p className="flex items-center gap-2 text-xs">
                0 <span aria-hidden="true" className="h-2 w-20 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--down) 18%, transparent), color-mix(in srgb, var(--down) 55%, transparent))" }} /> {eur(heat.max)}
              </p>
            )}
          </div>
        </Card>
      )}

      {mode === "anno" && (
        <>
      <div className="mb-4">
        <StatGroup
          items={[
            { label: "Mese più costoso", value: annual.maxSpesa ? eur(annual.maxSpesa.Spese) : "—", hint: annual.maxSpesa?.mese },
            { label: "Miglior risparmio", value: annual.maxRisp ? eur(annual.maxRisp.Risparmio) : "—", hint: annual.maxRisp?.mese },
            { label: "Categoria più costosa", value: annual.topSum ? eur(annual.topSum[1]) : "—", hint: annual.topSum && (catById[annual.topSum[0]]?.nome || "Senza categoria") },
            { label: "Categoria più usata", value: annual.topCount ? `${annual.topCount[1]} volte` : "—", hint: annual.topCount && (catById[annual.topCount[0]]?.nome || "Senza categoria") },
          ]}
        />
      </div>
      <Card className="mb-4 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          {crescita >= 0 ? <TrendingUp className="h-5 w-5 shrink-0 text-up" aria-hidden="true" /> : <TrendingDown className="h-5 w-5 shrink-0 text-down" aria-hidden="true" />}
          <p className="text-body text-ink">
            Liquidità {crescita >= 0 ? "cresciuta" : "diminuita"} di <b className={crescita >= 0 ? "text-up" : "text-down"}>{eur(Math.abs(crescita))}</b>
            {crescitaPct != null && <span className="text-muted"> ({crescita >= 0 ? "+" : "−"}{pct(Math.abs(crescitaPct))})</span>} rispetto a fine {year - 1}.
          </p>
        </div>
      </Card>

      <Card className="p-4 sm:p-6 mb-4">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 className="font-display text-lg text-ink">Andamento della liquidità</h2>
          <BtnGhost onClick={() => setCompare((v) => !v)} aria-pressed={compare} className={compare ? "!border-accent !text-accent-ink" : ""}>Confronta con {year - 1}</BtnGhost>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart aria-label="Andamento della liquidità" data={patSeries}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="mese" {...AXIS} />
              <YAxis {...AXIS_Y} width={52} />
              <Tooltip content={<ChartTip />} />
              <Area type="monotone" dataKey={String(year)} name={`Liquidità ${year}`} stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent)" fillOpacity={0.12} animationDuration={1000} connectNulls={false} />
              <Line type="monotone" dataKey="Variazione" name="Variazione da inizio anno" stroke="var(--up)" strokeWidth={2} dot={false} animationDuration={1100} connectNulls={false} />
              {compare && <Line type="monotone" dataKey={String(year - 1)} name={`Liquidità ${year - 1}`} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} animationDuration={800} connectNulls={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex gap-4 mt-2 text-xs text-muted flex-wrap">
          <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-accent" />Liquidità {year}</span>
          <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-up" />Variazione da inizio anno</span>
          {compare && <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-muted" />Liquidità {year - 1}</span>}
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 font-display text-lg text-ink">Mese per mese</h2>
        {/* sul telefono cinque colonne non ci stanno: una riga per mese */}
        <ul className="divide-y divide-line sm:hidden">
          {annual.rows.filter((r) => r.Entrate || r.Spese || r.Investimenti).map((r) => (
            <li key={r.m} className="py-3">
              <div className="flex items-baseline justify-between gap-3 text-body">
                <span className="text-ink">{r.mese}</span>
                <span className={`font-semibold tabular-nums ${r.Risparmio < 0 ? "text-down" : "text-ink"}`}>{eur(r.Risparmio)}</span>
              </div>
              <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-muted">
                <span>Entrate {eur(r.Entrate)}</span><span>Spese {eur(r.Spese)}</span>{r.Investimenti > 0 && <span>Investito {eur(r.Investimenti)}</span>}
              </p>
            </li>
          ))}
        </ul>
        <div className="hidden sm:block overflow-x-auto -mx-1 px-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-semibold">Mese</th>
                <th className="py-2 pr-3 font-semibold text-right">Entrate</th>
                <th className="py-2 pr-3 font-semibold text-right">Spese</th>
                <th className="py-2 pr-3 font-semibold text-right">Investito</th>
                <th className="py-2 font-semibold text-right">Risparmio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {annual.rows.map((r) => {
                const isMax = annual.maxSpesa && r.m === annual.maxSpesa.m && r.Spese > 0;
                const isBest = annual.maxRisp && r.m === annual.maxRisp.m && r.Risparmio > 0;
                return (
                  <tr key={r.m} className="hover:bg-field-muted transition-colors">
                    <td className={`py-2 pr-3 ${r.futuro ? "text-muted" : "text-ink"}`}>{r.mese} {isMax && <Flame className="ml-1 inline h-4 w-4 text-down" aria-label="Mese più costoso" />}{isBest && <Trophy className="ml-1 inline h-4 w-4 text-up" aria-label="Miglior risparmio" />}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-up">{r.Entrate ? eur(r.Entrate) : "—"}</td>
                    <td className={`py-2 pr-3 text-right tabular-nums ${isMax ? "text-down font-medium" : "text-ink"}`}>{r.Spese ? eur(r.Spese) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-muted">{r.Investimenti ? eur(r.Investimenti) : "—"}</td>
                    <td className={`py-2 text-right tabular-nums ${isBest ? "text-up font-medium" : r.Risparmio < 0 ? "text-down" : "text-ink"}`}>{r.Entrate || r.Spese ? eur(r.Risparmio) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
        </>
      )}
    </div>
  );
}