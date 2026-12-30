import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { addMonthsMk, eur, firstYear, labelMk, labelMkShort, mkOf, monthKey, parseMk } from "../utils/helpers";
import { MESI } from "../config/constants";
import { Plus } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { Dot } from "../components/ui/ListRow";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTip } from "../components/charts/ChartTip";
import { CountEur, EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, CURSOR, GRID, AXIS_Y } from "../components/charts/chartTheme";
import { isExpense, matchesQuery, totals } from "../utils/finance";
import { FiltriMovimenti } from "./movimenti/FiltriMovimenti";
import { StoricoPerAnno } from "./movimenti/StoricoPerAnno";
import { SelezioneMovimenti } from "./movimenti/SelezioneMovimenti";

export function Movimenti({ txs, catById, accById, data, setTxModal, update, notify, iniziale, onInizialeUsato }) {
  const [nowMk] = useState(() => monthKey(new Date()));
  const [vuoto] = useState(() => {
    const year = new Date().getFullYear();
    // pmode: tutto | mese | anno | intervallo
    return { pmode: "tutto", pMk: nowMk, pYear: year, pFrom: mkOf(year, 0), pTo: nowMk, fTipo: "", fCat: "", fSub: "", fConto: "" };
  });
  // chi arriva da un numero (un conto, una categoria, un giorno) trova già i filtri
  useEffect(() => { onInizialeUsato?.(); }, [onInizialeUsato]);
  const [q, setQ] = useState(iniziale?.q || "");
  const dq = useDeferredValue(q);
  const [filtri, setFiltri] = useState(() => ({ ...vuoto, ...iniziale, q: undefined }));
  const { pmode, pMk, pYear, pFrom, pTo, fTipo, fCat, fSub, fConto } = filtri;
  const [view, setView] = useState("gruppi"); // gruppi | lista
  const [limit, setLimit] = useState(60);
  const [scelti, setScelti] = useState(null); // null = non si sta selezionando
  const scegli = useCallback((t) => {
    if (t.tipo === "trasferimento") return;
    setScelti((s) => {
      const next = new Set(s);
      if (!next.delete(t.id)) next.add(t.id);
      return next;
    });
  }, []);
  const minYear = useMemo(() => firstYear(txs), [txs]);
  const set = (patch) => setFiltri((f) => ({ ...f, ...patch }));
  const azzera = () => setFiltri(vuoto);

  useEffect(() => {
    const timer = setTimeout(() => setLimit(60), 0);
    return () => clearTimeout(timer);
  }, [dq, filtri]);

  /* mesi del periodo (null = nessun filtro temporale) */
  const periodMonths = useMemo(() => {
    if (pmode === "mese") return [pMk];
    if (pmode === "anno") return MESI.map((_, m) => mkOf(pYear, m));
    if (pmode === "intervallo") {
      let a = pFrom, b = pTo;
      if (a > b) [a, b] = [b, a];
      const out = []; let mk = a;
      while (mk <= b) { out.push(mk); mk = addMonthsMk(mk, 1); }
      return out;
    }
    return null;
  }, [pmode, pMk, pYear, pFrom, pTo]);
  const periodSet = useMemo(() => (periodMonths ? new Set(periodMonths) : null), [periodMonths]);

  const filtered = useMemo(() => txs.filter((t) => {
    if (periodSet && !periodSet.has(monthKey(t.data))) return false;
    if (fCat && t.categoria !== fCat) return false;
    if (fSub && t.sottocategoria !== fSub) return false;
    if (fConto && t.conto !== fConto && t.contoDest !== fConto) return false;
    if (fTipo && t.tipo !== fTipo) return false;
    if (dq) {
      const testo = `${t.note || ""} ${t.compagnia || ""} ${catById[t.categoria]?.nome || ""} ${t.sottocategoria || ""} ${accById[t.conto]?.nome || ""} ${(t.tags || []).join(" ")}`;
      if (!matchesQuery(t, testo, dq)) return false;
    }
    return true;
  }), [txs, dq, fCat, fSub, fConto, fTipo, periodSet, catById, accById]);

  /* totali del set filtrato */
  const tot = useMemo(() => totals(filtered, catById), [filtered, catById]);
  const periodo = pmode === "tutto" ? "di sempre" : pmode === "mese" ? labelMk(pMk).toLowerCase() : pmode === "anno" ? String(pYear) : `da ${labelMk(periodMonths[0]).toLowerCase()} a ${labelMk(periodMonths.at(-1)).toLowerCase()}`;

  /* grafico spese mese per mese sul periodo (anno o intervallo) */
  const chartData = useMemo(() => {
    if (!periodMonths || pmode === "mese") return null;
    return periodMonths.map((mk) => {
      const mt = filtered.filter((t) => monthKey(t.data) === mk);
      return {
        // a cavallo di due anni il solo mese non basta
        mese: parseMk(periodMonths[0]).y !== parseMk(periodMonths.at(-1)).y ? labelMkShort(mk) : MESI[parseMk(mk).m],
        Spese: Math.round(mt.filter((t) => isExpense(t, catById)).reduce((s, t) => s + t.importo, 0)),
        Entrate: Math.round(mt.filter((t) => t.tipo === "entrata").reduce((s, t) => s + t.importo, 0)),
      };
    });
  }, [periodMonths, pmode, filtered, catById]);
  const chartAvg = useMemo(() => {
    if (!chartData) return null;
    const attivi = chartData.filter((r) => r.Spese > 0);
    return attivi.length ? attivi.reduce((s, r) => s + r.Spese, 0) / attivi.length : 0;
  }, [chartData]);

  /* distribuzione categorie del periodo filtrato */
  const catDist = useMemo(() => {
    const m = {};
    filtered.filter((t) => isExpense(t, catById)).forEach((t) => (m[t.categoria] = (m[t.categoria] || 0) + t.importo));
    const entries = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return { entries, max };
  }, [filtered, catById]);

  const hasFilters = Boolean(q) || pmode !== "tutto" || Boolean(fTipo || fCat || fSub || fConto);

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Movimenti" primary={<BtnPrimary onClick={() => setTxModal({})} className="max-md:hidden"><Plus className="h-4 w-4" aria-hidden="true" />Nuovo movimento</BtnPrimary>} />

      <FiltriMovimenti {...{ q, setQ, filtri, set, azzera, data, minYear }} count={filtered.length} />

      <div className="mb-4">
        <p className="mb-2 text-sm text-muted">Totali {periodo}{hasFilters && pmode === "tutto" ? ", con i filtri attivi" : ""}</p>
        <StatGroup
          className="grid-cols-2 lg:grid-cols-4"
          items={[
            { label: "Entrate", value: <CountEur value={tot.entrate} />, tone: "text-up" },
            { label: "Spese", value: <CountEur value={tot.spese} />, tone: "text-down" },
            { label: "Investito", value: <CountEur value={tot.investito} /> },
            { label: "Differenza", value: <CountEur value={tot.saldo} />, tone: tot.saldo >= 0 ? "text-ink" : "text-down" },
          ]}
        />
      </div>

      {/* grafici del periodo (anno / intervallo) */}
      {chartAvg > 0 && (
        <Card className="mb-4 p-4 sm:p-6">
          <h2 className="mb-4 font-display text-lg text-ink">Spese mese per mese</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart aria-label="Spese mese per mese" data={chartData}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="mese" {...AXIS} minTickGap={10} />
                <YAxis {...AXIS_Y} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Spese" fill="var(--down)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-sm text-muted">Media dei mesi con spese: <b className="text-ink">{eur(chartAvg)}</b></p>
          {catDist.entries.length > 0 && (
            <div className="mt-6 space-y-4">
              <h3 className="text-sm font-semibold text-muted">Spese per categoria</h3>
              {catDist.entries.map(([k, v]) => {
                const c = catById[k];
                const nome = c?.nome || "Senza categoria";
                return (
                  <div key={k}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 text-ink"><Dot color={c?.colore || "var(--muted)"} /><span className="truncate">{nome}</span></span>
                      <span className="shrink-0 tabular-nums text-muted">{eur(v)}</span>
                    </div>
                    <Meter label={`${nome}: ${eur(v)}`} max={catDist.max} segments={[{ key: k, value: v, color: c?.colore || "var(--muted)" }]} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="whitespace-nowrap text-sm text-muted">{filtered.length} {filtered.length === 1 ? "movimento" : "movimenti"}</p>
          {filtered.length > 0 && !scelti && <button type="button" onClick={() => setScelti(new Set())} className="min-h-11 rounded-full px-2 text-sm font-semibold text-accent-ink hover:underline">Seleziona</button>}
        </div>
        <div className="ml-auto">
          <Segmented label="Vista" value={view} onChange={setView} options={[{ value: "gruppi", label: "Per mese" }, { value: "lista", label: "Elenco" }]} />
        </div>
      </div>
      <StoricoPerAnno {...{ view, filtered, nowMk, limit, catById, accById }} searching={dq !== ""} onMore={() => setLimit((l) => l + 100)} onEdit={scelti ? scegli : setTxModal} selected={scelti} />
      {scelti && <SelezioneMovimenti {...{ scelti, setScelti, filtered, data, update, notify }} />}
      {filtered.length === 0 && (
        <Card className="p-4 text-center">
          <EmptyState text={hasFilters ? "Nessun movimento con questi filtri." : "Nessun movimento."} />
          {hasFilters
            ? <BtnGhost onClick={() => { setQ(""); azzera(); }} className="mb-2">Azzera filtri</BtnGhost>
            : <BtnPrimary onClick={() => setTxModal({})} className="mb-2">Nuovo movimento</BtnPrimary>}
        </Card>
      )}
    </div>
  );
}
