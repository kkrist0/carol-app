import { ResponsiveContainer, ComposedChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { eur, mkOf } from "../../utils/helpers";
import { Card } from "../../components/ui/Card";
import { BtnGhost } from "../../components/ui/Buttons";
import { Chip, EmptyState } from "../../components/ui/Typography";
import { ChartTip } from "../../components/charts/ChartTip";
import { StatGroup } from "../../components/ui/StatGroup";
import { AXIS, CURSOR, GRID } from "../../components/charts/chartTheme";

export function SezioneTfr({ st, anno, setTfrEdit }) {
  const serieAnno = st.tfrSerie.filter((t) => t.mk.startsWith(String(anno)));
  return (
    <div>
      <div className="mb-5">
        <StatGroup
          items={[
            { label: "TFR accantonato", value: eur(st.tfrTotale), hint: "al netto di anticipi", tone: "text-up" },
            { label: `Maturato nel ${anno}`, value: eur(st.tfrMaturatoAnno), hint: `${serieAnno.length} mesi` },
            { label: "Media mensile", value: eur(st.mediaTfrMese), hint: "ultimi 12 mesi" },
            { label: "Anticipi e liquidazioni", value: eur(st.tfrAnticipi), hint: st.tfrAnticipi > 0 ? "già percepiti" : "nessuno" },
          ]}
        />
      </div>

      <Card className="p-4 sm:p-5 mb-4">
        <h2 className="mb-1 font-display text-lg text-ink">Crescita del TFR</h2>
        <p className="text-xs text-muted mb-3">
          Quota annua = retribuzione ÷ 13,5, meno lo 0,5% per l'INPS, con
          rivalutazione dell'1,5%. Ogni mese resta modificabile a mano.
        </p>
        <div className="h-52 sm:h-60">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={st.tfrSerie.slice(-36)}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis
                dataKey="mese"
                {...AXIS}
                minTickGap={20}
              />
              <YAxis
                {...AXIS}
                width={48}
              />
              <Tooltip content={<ChartTip />} />
              <Area
                type="monotone"
                dataKey="totale"
                name="TFR accumulato"
                stroke="var(--accent)"
                strokeWidth={2.5}
                fill="var(--accent)"
                fillOpacity={0.12}
                animationDuration={1000}
              />
              <Bar
                dataKey="maturato"
                name="Maturato nel mese"
                fill="var(--muted)"
                maxBarSize={16}
                radius={[4, 4, 0, 0]}
                animationDuration={800}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 font-display text-lg text-ink">Proiezione</h2>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={st.proiezione}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="anno"
                  {...AXIS}
                />
                <YAxis
                  {...AXIS}
                  width={48}
                />
                <Tooltip
                  content={<ChartTip />}
                  cursor={CURSOR}
                />
                <Bar
                  dataKey="Stimato"
                  fill="var(--muted)"
                  maxBarSize={40}
                  radius={[6, 6, 0, 0]}
                  animationDuration={900}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted mt-2">
            Stima basata sulla media degli ultimi 12 mesi: indicativa, non una
            previsione contrattuale.
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg text-ink">Mese per mese · {anno}</h2>
            <BtnGhost
              onClick={() =>
                setTfrEdit({ mese: mkOf(anno, new Date().getMonth()) })
              }
            >
              Correggi mese
            </BtnGhost>
          </div>
          <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
            {serieAnno.map((t) => (
              <div
                key={t.mk}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-field-muted cursor-pointer transition-colors"
                onClick={() =>
                  setTfrEdit({
                    mese: t.mk,
                    maturato: t.maturato,
                    rivalutazione: t.rivalutazione,
                    anticipo: t.anticipo,
                    liquidazione: t.liquidazione,
                  })
                }
              >
                <span className="w-16 text-xs text-muted shrink-0">
                  {t.mese}
                </span>
                <span className="text-xs text-ink tabular-nums flex-1">
                  +{eur(t.maturato)}
                </span>
                {t.anticipo > 0 && <Chip tone="down">−{eur(t.anticipo)}</Chip>}
                {t.manuale && (
                  <span className="text-xs text-muted">manuale</span>
                )}
                <span className="text-xs text-ink tabular-nums">
                  {eur(t.totale)}
                </span>
              </div>
            ))}
            {!serieAnno.length && (
              <EmptyState text="Nessun dato per quest'anno: inserisci le buste paga o correggi un mese." />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
