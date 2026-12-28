import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Flame, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { addMonthsMk, endOfMonthIso, eur, firstYear, labelMk, labelMkShort, mkOf, monthKey, parseMk, todayISO } from "../utils/helpers";
import { netWorthAt } from "../utils/finance";
import { MESI, YEAR_MAX, VIEW_PERIOD_KEY } from "../config/constants";
import { storage } from "../services/storage";
import { Card } from "../components/ui/Card";
import { BtnGhost } from "../components/ui/Buttons";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { PeriodStepper } from "../components/ui/PeriodStepper";
import { StatGroup } from "../components/ui/StatGroup";
import { AXIS, CURSOR, GRID } from "../components/charts/chartTheme";
import { MonthNavigator } from "../components/shared/MonthNavigator";
import { MonthYearSelect } from "../components/shared/MonthYearSelect";
import { ChartTip } from "../components/charts/ChartTip";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function Report({ txs, catById, monthStats, data }) {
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
  const [pMk, setPMk] = useState(saved.pMk || nowMk);
  const [pYear, setPYear] = useState(saved.pYear || curYear);
  const [pFrom, setPFrom] = useState(saved.pFrom || mkOf(curYear, 0));
  const [pTo, setPTo] = useState(saved.pTo || nowMk);
  const [year, setYear] = useState(saved.pYear || curYear); // sezione annuale
  const [compare, setCompare] = useState(false);
  const minYear = useMemo(() => firstYear(txs), [txs]);

  /* memorizza l'ultimo periodo del report, su questo dispositivo */
  useEffect(() => {
    storage.set(VIEW_PERIOD_KEY, JSON.stringify({ mode, pMk, pYear, pFrom, pTo })).catch(() => {});
  }, [mode, pMk, pYear, pFrom, pTo]);
  useEffect(() => { 
    if (mode === "anno") {
      const timer = setTimeout(() => setYear(pYear), 0);
      return () => clearTimeout(timer);
    }
  }, [mode, pYear]);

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
    txs.filter((t) => t.tipo === "spesa" && periodSet.has(monthKey(t.data))).forEach((t) => (m[t.categoria] = (m[t.categoria] || 0) + t.importo));
    return Object.entries(m).map(([k, v]) => ({ name: catById[k]?.nome || "Senza categoria", value: Math.round(v), fill: catById[k]?.colore || "var(--muted)" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [txs, catById, periodSet]);

  /* heatmap giorno per giorno (solo modalità mese) */
  const heat = useMemo(() => {
    if (mode !== "mese") return null;
    const { y, m } = parseMk(pMk);
    const daysIn = new Date(y, m + 1, 0).getDate();
    const arr = Array.from({ length: daysIn }, (_, i) => ({ d: i + 1, v: 0 }));
    txs.filter((t) => t.tipo === "spesa" && monthKey(t.data) === pMk).forEach((t) => { arr[new Date(t.data + "T12:00:00").getDate() - 1].v += t.importo; });
    const max = Math.max(1, ...arr.map((x) => x.v));
    return { arr, max };
  }, [txs, mode, pMk]);

  /* confronto stesso mese anno precedente (modalità mese) */
  const yoy = useMemo(() => {
    if (mode !== "mese") return null;
    const { y, m } = parseMk(pMk);
    const prevMk = mkOf(y - 1, m);
    const a = monthStats(pMk), b = monthStats(prevMk);
    if (b.entrate === 0 && b.uscite === 0) return null;
    return { prevMk, dSpese: a.uscite - b.uscite, pctSpese: b.uscite > 0 ? ((a.uscite - b.uscite) / b.uscite) * 100 : null, dEntrate: a.entrate - b.entrate };
  }, [mode, pMk, monthStats]);

  const mediaGiorn = useMemo(() => {
    if (mode !== "mese") return null;
    const { y, m } = parseMk(pMk);
    const days = pMk === nowMk ? new Date().getDate() : new Date(y, m + 1, 0).getDate();
    return pStats.uscite / Math.max(1, days);
  }, [mode, pMk, pStats, nowMk]);

  /* ---- sezione annuale (come prima, con anni 2024-2028) ---- */
  const years = useMemo(() => {
    const ys = new Set(txs.map((t) => Number(t.data.slice(0, 4))));
    for (let y = minYear; y <= YEAR_MAX; y++) ys.add(y);
    return [...ys].sort((a, b) => b - a);
  }, [txs, minYear]);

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
    const spese = txs.filter((t) => t.tipo === "spesa" && t.data.startsWith(String(year)));
    const byCatSum = {}, byCatCount = {};
    spese.forEach((t) => { byCatSum[t.categoria] = (byCatSum[t.categoria] || 0) + t.importo; byCatCount[t.categoria] = (byCatCount[t.categoria] || 0) + 1; });
    const topSum = Object.entries(byCatSum).sort((a, b) => b[1] - a[1])[0];
    const topCount = Object.entries(byCatCount).sort((a, b) => b[1] - a[1])[0];
    const patEnd = patAt(year === now.getFullYear() ? todayISO() : endOfMonthIso(mkOf(year, 11)));
    const patEndPrev = patAt(endOfMonthIso(mkOf(year - 1, 11)));
    return { rows, totSpese, totEntrate, totInv, risparmioTot: totEntrate - totSpese - totInv, media, maxSpesa, maxRisp, topSum, topCount, patEnd, patEndPrev };
  }, [year, monthStats, txs, patAt]);

  const patSeries = useMemo(() => {
    const now = new Date();
    const patStart = patAt(endOfMonthIso(mkOf(year - 1, 11)));
    return MESI.map((label, m) => {
      const isFuture = year === now.getFullYear() && m > now.getMonth();
      const p = isFuture ? null : patAt(endOfMonthIso(mkOf(year, m)));
      const row = { mese: label, [String(year)]: p, "Risparmio accumulato": p == null ? null : Math.round(p - patStart) };
      if (compare) {
        const prevFuture = year - 1 === now.getFullYear() && m > now.getMonth();
        row[String(year - 1)] = prevFuture ? null : patAt(endOfMonthIso(mkOf(year - 1, m)));
      }
      return row;
    });
  }, [year, compare, patAt]);

  const crescita = annual.patEnd - annual.patEndPrev;
  const crescitaPct = annual.patEndPrev !== 0 ? (crescita / Math.abs(annual.patEndPrev)) * 100 : null;

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Report"
        tabs={<Segmented label="Periodo" value={mode} onChange={setMode} options={[{ value: "mese", label: "Mese" }, { value: "anno", label: "Anno" }, { value: "intervallo", label: "Intervallo" }]} />}
        secondary={
          mode === "mese" ? <MonthNavigator value={pMk} onChange={setPMk} minYear={minYear} />
          : mode === "anno" ? (
            <PeriodStepper
              label={pYear}
              onPrev={() => setPYear((y) => Math.max(minYear, y - 1))}
              onNext={() => setPYear((y) => Math.min(YEAR_MAX, y + 1))}
              prevDisabled={pYear <= minYear}
              nextDisabled={pYear >= YEAR_MAX}
            />
          ) : (
            // sul telefono due righe, Da e A, con i menu larghi uguali
            <div className="grid grid-cols-[1.5rem_1fr] items-center gap-2 sm:flex sm:flex-wrap max-sm:[&_select]:flex-1 [&_select]:min-h-[2.875rem]">
              <span className="text-sm text-muted sm:hidden">Da</span>
              <MonthYearSelect value={pFrom} onChange={setPFrom} minYear={minYear} />
              <span className="text-sm text-muted sm:hidden">A</span>
              <span className="text-sm text-muted max-sm:hidden">fino a</span>
              <MonthYearSelect value={pTo} onChange={setPTo} minYear={minYear} />
            </div>
          )
        }
      />

      {/* numeri del periodo */}
      <div className="mb-5">
        <StatGroup
          items={[
            { label: "Entrate", value: eur(pStats.entrate), tone: "text-up" },
            { label: "Spese", value: eur(pStats.uscite), tone: "text-down" },
            { label: "Risparmio", value: eur(pStats.risparmio), tone: pStats.risparmio >= 0 ? "text-up" : "text-down" },
            mode === "mese"
              ? { label: "Spesa media al giorno", value: eur(mediaGiorn || 0) }
              : { label: "Patrimonio a fine periodo", value: eur(patAt(periodEndIso)) },
          ]}
        />
      </div>

      {yoy && (
        <Card className="mb-5 p-4">
          <p className="text-[15px] text-ink">
            Rispetto a <b>{labelMk(yoy.prevMk).toLowerCase()}</b>: spese {yoy.dSpese >= 0 ? "aumentate" : "diminuite"} di <b className={yoy.dSpese >= 0 ? "text-down" : "text-up"}>{eur(Math.abs(yoy.dSpese))}</b>
            {yoy.pctSpese != null && <span className="text-muted"> ({yoy.dSpese >= 0 ? "+" : "−"}{Math.abs(yoy.pctSpese).toFixed(0)}%)</span>}, entrate {yoy.dEntrate >= 0 ? "in crescita" : "in calo"} di <b className={yoy.dEntrate >= 0 ? "text-up" : "text-down"}>{eur(Math.abs(yoy.dEntrate))}</b>.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
            <h2 className="font-display text-lg text-ink">Entrate e uscite, {periodLabel}</h2>
            <BtnGhost onClick={() => setShowTr((v) => !v)} aria-pressed={showTr} className={showTr ? "!border-accent !text-accent-ink" : ""}>
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />Trasferimenti
            </BtnGhost>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barsData} barGap={4}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="mese" {...AXIS} minTickGap={12} />
                <YAxis {...AXIS} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Entrate" fill="var(--up)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
                <Bar dataKey="Uscite" fill="var(--down)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
                {showTr && <Bar dataKey="Trasferiti" fill="var(--muted)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={700} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted mt-2">I trasferimenti tra conti sono spostamenti interni: non contano mai come entrate, uscite, budget o risparmio.</p>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg text-ink">Spese per categoria</h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="h-40 sm:h-56 w-full sm:w-1/2 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donut} dataKey="value" innerRadius="52%" outerRadius="82%" paddingAngle={3} animationDuration={1000}>
                    {donut.map((e, i) => <Cell key={i} fill={e.fill} stroke="transparent" />)}
                  </Pie>
                  <Tooltip content={<ChartTip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-y-1.5 text-sm sm:max-h-52 sm:overflow-y-auto sm:pr-1">
              {donut.map((d) => (
                <div key={d.name} className="flex items-center justify-between gap-2 min-w-0">
                  <span className="flex items-center gap-1.5 text-ink truncate"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.fill }} />{d.name}</span>
                  <span className="text-muted tabular-nums shrink-0">{eur(d.value)}</span>
                </div>
              ))}
              {donut.length === 0 && <p className="text-muted">Nessuna spesa nel periodo.</p>}
            </div>
          </div>
        </Card>
      </div>
      {heat && (
        <Card className="p-5 mb-8">
          <h2 className="mb-3 font-display text-lg text-ink">Spese giorno per giorno</h2>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(24px, 1fr))" }}>
            {heat.arr.map((x) => (
              <div key={x.d} title={`Giorno ${x.d}: ${eur(x.v)}`} className="grid aspect-square place-items-center rounded-md text-xs text-ink" style={{ background: x.v === 0 ? "var(--line)" : `color-mix(in srgb, var(--down) ${Math.round(18 + 37 * (x.v / heat.max))}%, transparent)` }}>{x.d}</div>
            ))}
          </div>
        </Card>
      )}

      {/* ==================== VISTA ANNUALE ==================== */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl text-ink">L’anno</h2>
        <Segmented label="Anno" value={year} onChange={setYear} options={years.filter((y) => y >= minYear && y <= YEAR_MAX).sort((a, b) => a - b).map((y) => ({ value: y, label: y }))} />
      </div>

      <div className="mb-4">
        <StatGroup
          items={[
            { label: `Entrate ${year}`, value: eur(annual.totEntrate), tone: "text-up" },
            { label: `Spese ${year}`, value: eur(annual.totSpese), tone: "text-down" },
            { label: "Risparmio totale", value: eur(annual.risparmioTot), tone: annual.risparmioTot >= 0 ? "text-up" : "text-down" },
            { label: "Spesa media al mese", value: eur(annual.media) },
          ]}
        />
      </div>
      <div className="mb-5">
        <StatGroup
          items={[
            { label: "Mese più costoso", value: annual.maxSpesa ? eur(annual.maxSpesa.Spese) : "—", hint: annual.maxSpesa?.mese },
            { label: "Miglior risparmio", value: annual.maxRisp ? eur(annual.maxRisp.Risparmio) : "—", hint: annual.maxRisp?.mese },
            { label: "Categoria più costosa", value: annual.topSum ? eur(annual.topSum[1]) : "—", hint: annual.topSum && `${catById[annual.topSum[0]]?.icona || ""} ${catById[annual.topSum[0]]?.nome || "Senza categoria"}` },
            { label: "Categoria più usata", value: annual.topCount ? `${annual.topCount[1]} volte` : "—", hint: annual.topCount && `${catById[annual.topCount[0]]?.icona || ""} ${catById[annual.topCount[0]]?.nome || "Senza categoria"}` },
          ]}
        />
      </div>
      <Card className="mb-5 p-4">
        <div className="flex items-center gap-3">
          {crescita >= 0 ? <TrendingUp className="h-5 w-5 shrink-0 text-up" aria-hidden="true" /> : <TrendingDown className="h-5 w-5 shrink-0 text-down" aria-hidden="true" />}
          <p className="text-[15px] text-ink">
            Patrimonio {crescita >= 0 ? "cresciuto" : "diminuito"} di <b className={crescita >= 0 ? "text-up" : "text-down"}>{eur(Math.abs(crescita))}</b>
            {crescitaPct != null && <span className="text-muted"> ({crescita >= 0 ? "+" : "−"}{Math.abs(crescitaPct).toFixed(1)}%)</span>} rispetto a fine {year - 1}.
          </p>
        </div>
      </Card>

      <Card className="p-5 mb-5">
        <h2 className="mb-3 font-display text-lg text-ink">Spese mensili</h2>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={annual.rows} barGap={3}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="mese" {...AXIS} />
              <YAxis {...AXIS} width={44} />
              <Tooltip content={<ChartTip />} cursor={CURSOR} />
              <Bar dataKey="Spese" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900}>
                {annual.rows.map((r, i) => <Cell key={i} fill="var(--down)" fillOpacity={r.futuro ? 0.15 : annual.maxSpesa && r.m === annual.maxSpesa.m ? 1 : 0.55} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-5 mb-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="font-display text-lg text-ink">Andamento del patrimonio</h2>
          <BtnGhost onClick={() => setCompare((v) => !v)} aria-pressed={compare} className={compare ? "!border-accent !text-accent-ink" : ""}>Confronta con {year - 1}</BtnGhost>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={patSeries}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="mese" {...AXIS} />
              <YAxis {...AXIS} width={52} />
              <Tooltip content={<ChartTip />} />
              <Area type="monotone" dataKey={String(year)} name={`Patrimonio ${year}`} stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent)" fillOpacity={0.12} animationDuration={1000} connectNulls={false} />
              <Line type="monotone" dataKey="Risparmio accumulato" stroke="var(--up)" strokeWidth={2} dot={false} animationDuration={1100} connectNulls={false} />
              {compare && <Line type="monotone" dataKey={String(year - 1)} name={`Patrimonio ${year - 1}`} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} animationDuration={800} connectNulls={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex gap-4 mt-2 text-xs text-muted flex-wrap">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-accent" />Patrimonio {year}</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-up" />Risparmio accumulato da inizio anno</span>
          {compare && <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-muted" />Patrimonio {year - 1}</span>}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg text-ink">Mese per mese</h2>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full min-w-104 text-[13px] sm:text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-semibold">Mese</th>
                <th className="py-2 pr-3 font-semibold text-right">Entrate</th>
                <th className="py-2 pr-3 font-semibold text-right">Spese</th>
                <th className="py-2 pr-3 font-semibold text-right">Investiti</th>
                <th className="py-2 font-semibold text-right">Risparmio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {annual.rows.map((r) => {
                const isMax = annual.maxSpesa && r.m === annual.maxSpesa.m && r.Spese > 0;
                const isBest = annual.maxRisp && r.m === annual.maxRisp.m && r.Risparmio > 0;
                return (
                  <tr key={r.m} className="hover:bg-field-muted transition-colors">
                    <td className={`py-2 pr-3 ${r.futuro ? "text-muted" : "text-ink"}`}>{r.mese} {isMax && <Flame className="ml-1 inline h-3.5 w-3.5 text-down" aria-label="Mese più costoso" />}{isBest && <Trophy className="ml-1 inline h-3.5 w-3.5 text-up" aria-label="Miglior risparmio" />}</td>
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
    </div>
  );
}