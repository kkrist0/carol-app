import { useMemo } from "react";
import { countryFlag, countryLabel, countryRegion } from "../../services/geo";
import { eur, quanti } from "../../utils/helpers";
import { Card } from "../../components/ui/Card";
import { MESI } from "../../config/constants";
import { EmptyState } from "../../components/ui/Typography";
import { Bar, CartesianGrid, Cell, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTip } from "../../components/charts/ChartTip";
import { StatGroup } from "../../components/ui/StatGroup";
import { Meter } from "../../components/ui/Meter";
import { AXIS, CURSOR, GRID, AXIS_Y, tinted } from "../../components/charts/chartTheme";
import { CONTINENT_COLORS, travelExpenseCategory } from "./comune";

/* ---- Statistiche viaggi ---- */
export function TripStats({ st, inProgramma, categoriesById }) {
  const { fatti: trips, speseFatte: expenses } = st;
  const perAnno = useMemo(() => {
    const m = {};
    trips.forEach((t) => { if (!t.partenza) return; const y = t.partenza.slice(0, 4); m[y] = m[y] || { anno: y, Viaggi: 0, Spesa: 0 }; m[y].Viaggi++; });
    // un volo pagato l'anno prima è una spesa di quel viaggio: conta nell'anno in cui si parte
    const annoDi = Object.fromEntries(trips.map((t) => [t.id, t.partenza?.slice(0, 4)]));
    expenses.forEach((e) => { const x = m[annoDi[e.tripId]]; if (x) x.Spesa += e.importo; });
    return Object.values(m).sort((a, b) => a.anno.localeCompare(b.anno)).map((x) => ({ ...x, Spesa: Math.round(x.Spesa) }));
  }, [trips, expenses]);
  const perCat = useMemo(() => {
    const m = {};
    expenses.forEach((expense) => {
      const category = travelExpenseCategory(expense, categoriesById);
      const current = m[category.nome] || { name: category.nome, value: 0, colore: category.colore };
      current.value += expense.importo;
      m[category.nome] = current;
    });
    const arr = Object.values(m).map((category) => ({ ...category, value: Math.round(category.value) })).sort((a, b) => b.value - a.value);
    const max = Math.max(1, ...arr.map((a) => a.value));
    return { arr, max };
  }, [expenses, categoriesById]);
  const perContinente = useMemo(() => {
    const m = {};
    trips.forEach((t) => { const r = countryRegion(t.paese) || "Altro"; m[r] = (m[r] || 0) + 1; });
    return Object.entries(m).map(([k, v]) => ({ name: k, value: v, fill: CONTINENT_COLORS[k] || "var(--muted)" }));
  }, [trips]);

  // a pari merito non c'è un primo: lo si dice invece di sceglierne uno a caso
  const primato = (voce, nome, uno, molti) => (voce
    ? { value: nome(voce[0]), hint: quanti(voce[1], uno, molti) }
    : { value: "—", hint: st.nViaggi > 0 && "più di uno a pari merito" });
  const cards = [
    { label: "Paese più visitato", ...primato(st.topPaese, (k) => `${countryFlag(k)} ${countryLabel(k)}`, "viaggio", "viaggi") },
    { label: "Città più visitata", ...primato(st.topCitta, (k) => k, "volta", "volte") },
    { label: "Spesa media a viaggio", value: eur(st.mediaViaggio) },
    { label: "Spesa media al giorno", value: eur(st.mediaGiorno) },
    { label: "Mese preferito", ...primato(st.topMese, (k) => MESI[+k], "viaggio", "viaggi") },
    { label: "Anno con più viaggi", ...primato(st.topAnno, (k) => k, "viaggio", "viaggi") },
    { label: "Voli registrati", value: st.nVoli },
    { label: "Spese hotel", value: st.nHotel },
  ];

  return (
    <div>
      {inProgramma > 0 && <p className="mb-4 text-sm text-muted">{inProgramma === 1 ? "Il viaggio in programma si conterà" : `I ${inProgramma} viaggi in programma si conteranno`} da quando parti.</p>}
      <div className="mb-4">
        <StatGroup items={cards} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-6">
          <h2 className="mb-4 font-display text-lg text-ink">Viaggi e spesa per anno</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart aria-label="Viaggi e spese per anno" data={perAnno}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="anno" {...AXIS} />
                <YAxis {...AXIS_Y} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Spesa" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4 sm:p-6">
          <h2 className="mb-4 font-display text-lg text-ink">Continenti esplorati</h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="h-40 sm:h-56 w-full sm:w-1/2 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart aria-label="Viaggi per continente"><Pie data={perContinente} dataKey="value" innerRadius="50%" outerRadius="82%" paddingAngle={4} animationBegin={0} animationDuration={600}>{perContinente.map((e, i) => <Cell key={i} fill={tinted(e.fill)} stroke="transparent" />)}</Pie><Tooltip content={<ChartTip />} /></PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-2 text-xs flex-1">
              {perContinente.map((c) => (
                <div key={c.name} className="flex justify-between gap-2"><span className="flex items-center gap-2 text-ink"><span className="w-2 h-2 rounded-full" style={{ background: tinted(c.fill) }} />{c.name}</span><span className="text-muted tabular-nums">{c.value}</span></div>
              ))}
              {!perContinente.length && <p className="text-muted">Nessun viaggio.</p>}
            </div>
          </div>
        </Card>
      </div>
      <Card className="p-4 sm:p-6 mt-4">
        <h2 className="mb-4 font-display text-lg text-ink">Dove finiscono i soldi in viaggio</h2>
        <div className="space-y-2">
          {perCat.arr.map((c) => (
            <div key={c.name}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{c.name}</span>
                <span className="shrink-0 tabular-nums text-muted">{eur(c.value)}</span>
              </div>
              <Meter label={`${c.name}: ${eur(c.value)}`} max={perCat.max} segments={[{ key: c.name, value: c.value, color: c.colore }]} />
            </div>
          ))}
          {!perCat.arr.length && <EmptyState text="Nessuna spesa di viaggio registrata." />}
        </div>
      </Card>
    </div>
  );
};
