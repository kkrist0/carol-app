import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { addMonthsMk, eur, labelMk, labelMkShort, mkOf, monthKey, parseMk } from "../utils/helpers";
import { MESI, YEAR_MAX, YEAR_MIN } from "../config/constants";
import { ChevronDown, ListFilter, Plus, X } from "lucide-react";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { Card } from "../components/ui/Card";
import { MonthNavigator } from "../components/shared/MonthNavigator";
import { MonthYearSelect } from "../components/shared/MonthYearSelect";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTip } from "../components/charts/ChartTip";
import { Input, Select } from "../components/ui/Forms";
import { CountEur, EmptyState } from "../components/ui/Typography";
import { TxList } from "../components/shared/TxList";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { PeriodStepper } from "../components/ui/PeriodStepper";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, CURSOR, GRID } from "../components/charts/chartTheme";

export function Movimenti({ txs, catById, accById, data, setTxModal, softDelete }) {
  const [nowMk] = useState(() => monthKey(new Date()));
  const [curYear] = useState(() => new Date().getFullYear());
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [fCat, setFCat] = useState("");
  const [fConto, setFConto] = useState("");
  const [fTipo, setFTipo] = useState("");
  const [pmode, setPmode] = useState("tutto"); // tutto | mese | anno | intervallo
  const [pMk, setPMk] = useState(nowMk);
  const [pYear, setPYear] = useState(curYear);
  const [pFrom, setPFrom] = useState(mkOf(curYear, 0));
  const [pTo, setPTo] = useState(nowMk);
  const [view, setView] = useState("gruppi"); // gruppi | lista
  const [limit, setLimit] = useState(60);
  const [expandedGroups, setExpandedGroups] = useState(new Set([nowMk]));
  const [showFilters, setShowFilters] = useState(false);

  // Effetto che controlla il campo di ricerca
  useEffect(() => {
    if (dq === "") {
      const timer = setTimeout(() => setExpandedGroups(new Set([nowMk])), 0);
      return () => clearTimeout(timer);
    }
  }, [dq, nowMk]);

  const toggleGroup = (mk) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(mk)) next.delete(mk);
      else next.add(mk);
      return next;
    });
  };
  useEffect(() => { 
    const timer = setTimeout(() => setLimit(60), 0);
    return () => clearTimeout(timer);
  }, [dq, fCat, fConto, fTipo, pmode, pMk, pYear, pFrom, pTo]);

  /* mesi del periodo (null = nessun filtro temporale) */
  const periodMonths = useMemo(() => {
    if (pmode === "mese") return [pMk];
    if (pmode === "anno") return MESI.map((_, m) => mkOf(pYear, m));
    if (pmode === "intervallo") {
      let a = pFrom, b = pTo;
      if (a > b) [a, b] = [b, a];
      const out = []; let mk = a;
      while (mk <= b && out.length < 72) { out.push(mk); mk = addMonthsMk(mk, 1); }
      return out;
    }
    return null;
  }, [pmode, pMk, pYear, pFrom, pTo]);
  const periodSet = useMemo(() => (periodMonths ? new Set(periodMonths) : null), [periodMonths]);

  const filtered = useMemo(() => txs.filter((t) => {
    if (periodSet && !periodSet.has(monthKey(t.data))) return false;
    if (fCat && t.categoria !== fCat) return false;
    if (fConto && t.conto !== fConto && t.contoDest !== fConto) return false;
    if (fTipo && t.tipo !== fTipo) return false;
    if (dq) {
      const s = `${t.note || ""} ${t.compagnia || ""} ${catById[t.categoria]?.nome || ""} ${t.sottocategoria || ""} ${accById[t.conto]?.nome || ""} ${(t.tags || []).join(" ")}`.toLowerCase();
      const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const query = escapeRegExp(dq.toLowerCase());
      const regex = new RegExp(`\\b${query}`, 'i');
      if (!regex.test(s)) return false;
    }
    return true;
  }), [txs, dq, fCat, fConto, fTipo, periodSet, catById, accById]);

  /* totali del set filtrato */
  const tot = useMemo(() => {
    const spese = filtered.filter((t) => t.tipo === "spesa").reduce((s, t) => s + t.importo, 0);
    const entrate = filtered.filter((t) => t.tipo === "entrata").reduce((s, t) => s + t.importo, 0);
    return { spese, entrate };
  }, [filtered]);

  /* raggruppamento per mese (desc) */
  const groups = useMemo(() => {
    const m = new Map();
    filtered.forEach((t) => { const mk = monthKey(t.data); if (!m.has(mk)) m.set(mk, []); m.get(mk).push(t); });
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([mk, list]) => ({
      mk, list,
      spese: list.filter((t) => t.tipo === "spesa").reduce((s, t) => s + t.importo, 0),
      entrate: list.filter((t) => t.tipo === "entrata").reduce((s, t) => s + t.importo, 0),
      saldo: list.filter((t) => t.tipo === "entrata").reduce((s, t) => s + t.importo, 0) - list.filter((t) => t.tipo === "spesa").reduce((s, t) => s + t.importo, 0),
    }));
  }, [filtered]);

  /* grafico spese mese per mese sul periodo (anno o intervallo) */
  const chartData = useMemo(() => {
    if (!periodMonths || pmode === "mese") return null;
    return periodMonths.map((mk) => {
      const mt = filtered.filter((t) => monthKey(t.data) === mk);
      return {
        mese: periodMonths.length > 12 ? labelMkShort(mk) : MESI[parseMk(mk).m],
        Spese: Math.round(mt.filter((t) => t.tipo === "spesa").reduce((s, t) => s + t.importo, 0)),
        Entrate: Math.round(mt.filter((t) => t.tipo === "entrata").reduce((s, t) => s + t.importo, 0)),
      };
    });
  }, [periodMonths, pmode, filtered]);
  const chartAvg = useMemo(() => {
    if (!chartData) return null;
    const attivi = chartData.filter((r) => r.Spese > 0);
    return attivi.length ? attivi.reduce((s, r) => s + r.Spese, 0) / attivi.length : 0;
  }, [chartData]);

  /* distribuzione categorie del periodo filtrato */
  const catDist = useMemo(() => {
    const m = {};
    filtered.filter((t) => t.tipo === "spesa").forEach((t) => (m[t.categoria] = (m[t.categoria] || 0) + t.importo));
    const entries = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return { entries, max };
  }, [filtered]);

  const visible = filtered.slice(0, limit);
  const hasFilters = Boolean(q || fTipo || fCat || fConto);
  const clearFilters = () => { setQ(""); setFTipo(""); setFCat(""); setFConto(""); };
  const saldo = tot.entrate - tot.spese;

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Movimenti">
        <BtnPrimary onClick={() => setTxModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo</BtnPrimary>
      </PageHeader>

      {/* periodo e filtri */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Periodo"
            value={pmode}
            onChange={setPmode}
            options={[{ value: "tutto", label: "Tutto" }, { value: "mese", label: "Mese" }, { value: "anno", label: "Anno" }, { value: "intervallo", label: "Intervallo" }]}
          />
          {pmode === "mese" && <MonthNavigator value={pMk} onChange={setPMk} />}
          {pmode === "anno" && (
            <PeriodStepper
              label={pYear}
              onPrev={() => setPYear((y) => Math.max(YEAR_MIN, y - 1))}
              onNext={() => setPYear((y) => Math.min(YEAR_MAX, y + 1))}
              prevDisabled={pYear <= YEAR_MIN}
              nextDisabled={pYear >= YEAR_MAX}
            />
          )}
          {pmode === "intervallo" && (
            <div className="flex flex-wrap items-center gap-2">
              <MonthYearSelect value={pFrom} onChange={setPFrom} />
              <span className="text-sm text-muted">fino a</span>
              <MonthYearSelect value={pTo} onChange={setPTo} />
            </div>
          )}

          <BtnGhost onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters} className={`ml-auto md:hidden ${hasFilters ? "!border-accent !text-accent-ink" : ""}`}>
            <ListFilter className="h-4 w-4" aria-hidden="true" />Filtri
          </BtnGhost>
        </div>

        <div className={`${showFilters ? "grid" : "hidden"} mt-3 grid-cols-1 gap-3 sm:grid-cols-2 md:grid lg:grid-cols-4`}>
          <Input placeholder="Cerca note, categorie, tag…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select value={fTipo} onChange={(e) => setFTipo(e.target.value)}><option value="">Tutti i tipi</option><option value="spesa">Spese</option><option value="entrata">Entrate</option><option value="trasferimento">Trasferimenti</option></Select>
          <Select value={fCat} onChange={(e) => setFCat(e.target.value)}><option value="">Tutte le categorie</option>{[...data.categories].sort((a, b) => a.ordine - b.ordine).map((c) => <option key={c.id} value={c.id}>{c.icona} {c.nome}</option>)}</Select>
          <Select value={fConto} onChange={(e) => setFConto(e.target.value)}><option value="">Tutti i conti</option>{data.accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select>
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <BtnGhost onClick={clearFilters}><X className="h-4 w-4" aria-hidden="true" />Azzera filtri</BtnGhost>
          </div>
        )}
      </Card>

      <div className="mb-4">
        <StatGroup
          className="grid-cols-1 min-[360px]:grid-cols-3"
          items={[
            { label: "Spese", value: <CountEur value={tot.spese} />, tone: "text-down" },
            { label: "Entrate", value: <CountEur value={tot.entrate} />, tone: "text-up" },
            { label: "Saldo", value: <CountEur value={saldo} />, tone: saldo >= 0 ? "text-ink" : "text-down" },
          ]}
        />
      </div>

      {/* grafici del periodo (anno / intervallo) */}
      {chartData && (
        <Card className="mb-4 p-4 sm:p-5">
          <h2 className="mb-3 font-display text-lg text-ink">Spese mese per mese</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="mese" {...AXIS} minTickGap={10} />
                <YAxis {...AXIS} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Spese" fill="var(--down)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {chartAvg > 0 && <p className="mt-2 text-sm text-muted">Media dei mesi con spese: <b className="text-ink">{eur(chartAvg)}</b></p>}
          {catDist.entries.length > 0 && (
            <div className="mt-5 space-y-3">
              <h3 className="text-sm font-semibold text-muted">Spese per categoria</h3>
              {catDist.entries.map(([k, v]) => {
                const c = catById[k];
                const nome = c?.nome || "Senza categoria";
                return (
                  <div key={k}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-ink">{c?.icona} {nome}</span>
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

      {/* vista: raggruppata / lista */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{filtered.length} movimenti</p>
        <Segmented label="Vista" value={view} onChange={setView} options={[{ value: "gruppi", label: "Per mese" }, { value: "lista", label: "Elenco" }]} />
      </div>
      {view === "gruppi" ? (
        <div className="space-y-4">
          {groups.map((g) => {
            // È espanso se c'è del testo nella ricerca, OPPURE se l'utente/il default lo ha espanso
            const isExpanded = dq !== "" ? true : expandedGroups.has(g.mk);

            return (
              <Card key={g.mk} className="p-4">
                {/* si apre e chiude solo se non si sta cercando */}
                <button type="button" aria-expanded={isExpanded} disabled={dq !== ""} onClick={() => toggleGroup(g.mk)} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
                  <span className="flex items-center gap-2 font-display text-lg text-ink">
                    <ChevronDown className={`h-4 w-4 text-muted transition-transform ${isExpanded ? "" : "-rotate-90"}`} aria-hidden="true" />
                    {labelMk(g.mk)}
                  </span>
                  <span className={`mr-1 shrink-0 text-[15px] font-semibold tabular-nums ${g.saldo >= 0 ? "text-up" : "text-down"}`}>
                    {g.saldo > 0 ? "+" : g.saldo < 0 ? "−" : ""}{eur(Math.abs(g.saldo))}
                  </span>
                </button>
                {isExpanded && (
                  <div className="mt-2" style={{ animation: "fadeIn .2s ease-out" }}>
                    <TxList txs={g.list} catById={catById} accById={accById} onEdit={setTxModal} onDelete={softDelete} />
                    <p className="mt-2 border-t border-line pt-2 text-right text-xs text-muted">Totale {MESI[parseMk(g.mk).m]}: <b className="text-ink">{eur(g.spese)}</b> di spese{g.entrate > 0 ? ` e ${eur(g.entrate)} di entrate` : ""}</p>
                  </div>
                )}
              </Card>
            );
          })}
          {groups.length === 0 && <Card className="p-4"><EmptyState text="Nessun movimento con questi filtri." /></Card>}
        </div>
      ) : (
        <Card className="p-4">
          <TxList txs={visible} catById={catById} accById={accById} onEdit={setTxModal} onDelete={softDelete} />
          {filtered.length === 0 && <EmptyState text="Nessun risultato con questi filtri." />}
          {filtered.length > visible.length && (
            <BtnGhost onClick={() => setLimit((l) => l + 100)} className="mt-3 w-full">Mostra altri {Math.min(100, filtered.length - visible.length)}</BtnGhost>
          )}
        </Card>
      )}
    </div>
  );
}
