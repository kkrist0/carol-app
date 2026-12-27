import { useState, useMemo } from "react";
import { Check, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Area, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { eur, labelMk, mkOf } from "../../utils/helpers";
import { cedoliniStore } from "../../services/cedoliniStore";
import { Card } from "../../components/ui/Card";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { EmptyState } from "../../components/ui/Typography";
import { ChartTip } from "../../components/charts/ChartTip";
import { nettoTotale } from "../../hooks/useCarriera";
import { Segmented } from "../../components/ui/Segmented";
import { StatGroup } from "../../components/ui/StatGroup";
import { Meter } from "../../components/ui/Meter";
import { AXIS, CURSOR, GRID } from "../../components/charts/chartTheme";
import { VisoreCedolino } from "./Cedolino";

export function SezioneStipendio({
  st,
  anno,
  setBustaEdit,
  eliminaBusta,
  setGenOpen,
  jobAttivo,
}) {
  const [vista, setVista] = useState("mensile");
  const [cedolinoAperto, setCedolinoAperto] = useState(null);

  const apriCedolino = async (b) => {
    const dati =
      b.cedolino?.tipo === "file" ? await cedoliniStore.leggi(b.id) : null;
    setCedolinoAperto({
      valore: {
        ...b.cedolino,
        nome: b.cedolino?.nome || `Cedolino ${labelMk(b.mese)}`,
      },
      dati,
    });
  };

  const chartDataMesi = useMemo(() => {
    return st.mesiAnno.map((m) => {
      const b = m.busta;
      if (!b)
        return {
          ...m,
          nettoBase: 0,
          nettoExtra: 0,
          trattBase: 0,
          trattExtra: 0,
        };

      const lordoBase = b.lordo || 0;
      const lordoExtraTassabile =
        (b.bonus || 0) +
        (b.straordinari || 0) +
        (b.premio || 0) +
        (b.tredicesima || 0) +
        (b.quattordicesima || 0) +
        (b.altre || 0);
      const rimborsi = b.rimborsi || 0;

      const lordoTotaleTassabile = lordoBase + lordoExtraTassabile;
      const trattenute = b.trattenute || 0;

      let trattBase = 0,
        trattExtra = 0;
      if (lordoTotaleTassabile > 0) {
        trattBase = (lordoBase / lordoTotaleTassabile) * trattenute;
        trattExtra = (lordoExtraTassabile / lordoTotaleTassabile) * trattenute;
      }

      return {
        ...m,
        nettoBase: Math.round((lordoBase - trattBase) * 100) / 100,
        nettoExtra:
          Math.round((lordoExtraTassabile - trattExtra + rimborsi) * 100) / 100,
        trattBase: Math.round(trattBase * 100) / 100,
        trattExtra: Math.round(trattExtra * 100) / 100,
      };
    });
  }, [st.mesiAnno]);

  const chartDataAnni = useMemo(() => {
    const map = {};
    (st.payslips || []).forEach((b) => {
      const y = b.mese.slice(0, 4);
      if (!map[y])
        map[y] = {
          anno: y,
          lordoBase: 0,
          lordoExtra: 0,
          rimborsi: 0,
          trattenute: 0,
        };

      map[y].lordoBase += b.lordo || 0;
      map[y].lordoExtra +=
        (b.bonus || 0) +
        (b.straordinari || 0) +
        (b.premio || 0) +
        (b.tredicesima || 0) +
        (b.quattordicesima || 0) +
        (b.altre || 0);
      map[y].rimborsi += b.rimborsi || 0;
      map[y].trattenute += b.trattenute || 0;
    });

    return Object.values(map)
      .sort((a, b) => a.anno.localeCompare(b.anno))
      .map((y) => {
        const lordoTotaleTassabile = y.lordoBase + y.lordoExtra;
        let trattBase = 0,
          trattExtra = 0;
        if (lordoTotaleTassabile > 0) {
          trattBase = (y.lordoBase / lordoTotaleTassabile) * y.trattenute;
          trattExtra = (y.lordoExtra / lordoTotaleTassabile) * y.trattenute;
        }

        return {
          anno: y.anno,
          nettoBase: Math.round((y.lordoBase - trattBase) * 100) / 100,
          nettoExtra:
            Math.round((y.lordoExtra - trattExtra + y.rimborsi) * 100) / 100,
          trattExtra: Math.round(trattExtra * 100) / 100,
          trattBase: Math.round(trattBase * 100) / 100,
        };
      });
  }, [st.payslips]);

  return (
    <div>
      <div className="mb-5">
        <StatGroup
          items={[
            { label: `Totale percepito ${anno}`, value: eur(st.totNetto), hint: `${st.conDati.length} mesi registrati`, tone: "text-up" },
            { label: `Lordo ${anno}`, value: eur(st.totLordo), hint: st.conDati.length ? `media ${eur(st.mediaLordo)} al mese` : null },
            { label: "Netto medio", value: eur(st.mediaNetto), hint: "per mese registrato" },
            { label: "Rispetto all’anno prima", value: st.confronto ? `${st.confronto.crescita >= 0 ? "+" : ""}${st.confronto.crescita.toFixed(1)}%` : "—", hint: st.confronto ? `${st.confronto.mesi === 1 ? "stesso mese" : `stessi ${st.confronto.mesi} mesi`} del ${anno - 1}: ${eur(st.confronto.precedente)}` : "nessun mese in comune", tone: !st.confronto || st.confronto.crescita >= 0 ? "text-up" : "text-down" },
            { label: "Bonus e premi", value: eur(st.totBonus), hint: st.mediaBonus > 0 ? `media ${eur(st.mediaBonus)} quando c’è` : "nessuno quest’anno" },
            { label: "Straordinari", value: eur(st.totStraordinari), hint: st.totRimborsi > 0 ? `+ ${eur(st.totRimborsi)} di rimborsi` : "nessun rimborso" },
            { label: "Tasse e contributi stimati", value: eur(st.tasseStimate), hint: `circa il ${st.aliquota.toFixed(0)}% del lordo`, tone: "text-down" },
            { label: "TFR maturato nell’anno", value: eur(st.tfrMaturatoAnno), hint: `totale ${eur(st.tfrTotale)}` },
          ]}
        />
      </div>

      <Card className="p-4 sm:p-5 mb-4">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h2 className="font-display text-lg text-ink">
            {vista === "mensile" ? `Andamento ${anno}` : "Confronto tra anni"}
          </h2>
          <Segmented label="Vista del grafico" value={vista} onChange={setVista} options={[{ value: "mensile", label: "Mese per mese" }, { value: "anni", label: "Per anno" }]} />
        </div>
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            {vista === "mensile" ? (
              <ComposedChart data={chartDataMesi}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="mese"
                  {...AXIS}
                />
                <YAxis
                  {...AXIS}
                  width={44}
                />
                <Tooltip
                  content={<ChartTip />}
                  cursor={CURSOR}
                />

                <Area
                  type="monotone"
                  dataKey="nettoBase"
                  name="Netto base"
                  stackId="1"
                  stroke="var(--up)"
                  strokeWidth={2}
                  fill="var(--up)"
                  fillOpacity={0.22}
                  
                  animationDuration={800}
                />
                <Area
                  type="monotone"
                  dataKey="nettoExtra"
                  name="Extra netti"
                  stackId="1"
                  stroke="var(--warn)"
                  strokeWidth={2}
                  fill="var(--warn)"
                  fillOpacity={0.22}
                  
                  animationDuration={800}
                />
                <Area
                  type="monotone"
                  dataKey="trattExtra"
                  name="Tratt. su extra"
                  stackId="1"
                  stroke="var(--muted)"
                  strokeWidth={2}
                  fill="var(--muted)"
                  fillOpacity={0.22}
                  
                  animationDuration={800}
                />
                <Area
                  type="monotone"
                  dataKey="trattBase"
                  name="Tratt. base"
                  stackId="1"
                  stroke="var(--down)"
                  strokeWidth={2}
                  fill="var(--down)"
                  fillOpacity={0.22}
                  
                  animationDuration={800}
                />
              </ComposedChart>
            ) : (
              <ComposedChart data={chartDataAnni}>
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
                  dataKey="nettoBase"
                  name="Netto base"
                  fill="var(--up)"
                  maxBarSize={32}
                  radius={[4, 4, 0, 0]}
                  animationDuration={900}
                />
                <Bar
                  dataKey="nettoExtra"
                  name="Extra netti"
                  fill="var(--warn)"
                  maxBarSize={32}
                  radius={[4, 4, 0, 0]}
                  animationDuration={900}
                />
                <Bar
                  dataKey="trattExtra"
                  name="Tratt. su extra"
                  fill="var(--muted)"
                  maxBarSize={32}
                  radius={[4, 4, 0, 0]}
                  animationDuration={900}
                />
                <Bar
                  dataKey="trattBase"
                  name="Tratt. base"
                  fill="var(--down)"
                  maxBarSize={32}
                  radius={[4, 4, 0, 0]}
                  animationDuration={900}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-4 sm:p-5 mb-4">
        <h2 className="mb-3 font-display text-lg text-ink">
          Da cosa è composto il {anno}
        </h2>
        <div className="space-y-2">
          {[
            {
              l: "Stipendio netto base",
              v:
                st.totNetto -
                st.totBonus -
                st.totStraordinari -
                st.totRimborsi,
              c: "var(--up)",
            },
            { l: "Bonus e premi", v: st.totBonus, c: "var(--warn)" },
            { l: "Straordinari", v: st.totStraordinari, c: "var(--accent)" },
            { l: "Rimborsi spese", v: st.totRimborsi, c: "var(--muted)" },
            { l: "Tasse e contributi", v: st.tasseStimate, c: "var(--down)" },
          ]
            .filter((x) => x.v > 0)
            .map((x) => {
              const max = Math.max(1, st.totLordo);
              return (
                <div key={x.l}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ink">{x.l}</span>
                    <span className="shrink-0 tabular-nums text-muted">{eur(x.v)}</span>
                  </div>
                  <Meter label={`${x.l}: ${eur(x.v)}`} max={max} segments={[{ key: x.l, value: x.v, color: x.c }]} />
                </div>
              );
            })}
          {st.totLordo === 0 && (
            <EmptyState text="Nessuna busta paga registrata per quest'anno." />
          )}
        </div>
      </Card>

      {cedolinoAperto && (
        <VisoreCedolino
          valore={cedolinoAperto.valore}
          dati={cedolinoAperto.dati}
          onClose={() => setCedolinoAperto(null)}
        />
      )}

      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h2 className="font-display text-lg text-ink">Buste paga {anno}</h2>
          <div className="flex gap-2">
            <BtnGhost onClick={() => setGenOpen(true)}>
              <Zap className="h-4 w-4" aria-hidden="true" />Genera anno
            </BtnGhost>
            <BtnPrimary
              onClick={() =>
                setBustaEdit({
                  mese: mkOf(anno, new Date().getMonth()),
                  jobId: jobAttivo?.id || "",
                })
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />Mese
            </BtnPrimary>
          </div>
        </div>
        <div className="space-y-1.5">
          {st.mesiAnno.map((m) => {
            const b = m.busta;
            return (
              <div
                key={m.mk}
                className={`group flex items-center gap-3 p-3 rounded-[10px] border transition-all ${
                  b
                    ? "bg-raised border-line hover:bg-field-muted cursor-pointer"
                    : m.futuro
                    ? "border-transparent opacity-40"
                    : "border-dashed border-line hover:border-accent cursor-pointer"
                }`}
                onClick={() =>
                  !m.futuro &&
                  setBustaEdit(b || { mese: m.mk, jobId: st.jobs[0]?.id || "" })
                }
              >
                <span className="w-16 sm:w-24 text-sm text-ink shrink-0">
                  {labelMk(m.mk).split(" ")[0]}
                </span>
                {b ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink">
                        <span className="whitespace-nowrap">
                          <span className="text-muted text-xs mr-1.5">
                            Netto:
                          </span>
                          <b className="tabular-nums font-display text-base">
                            {eur(nettoTotale(b))}
                          </b>
                        </span>
                        {b.lordo > 0 && (
                          <span className="whitespace-nowrap text-xs text-muted">
                            lordo {eur(b.lordo)}
                          </span>
                        )}
                      </p>
                      <p className="text-xs mt-0.5 flex items-center gap-1.5 flex-wrap">
                        {b.cedolino ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              apriCedolino(b);
                            }}
                            className="text-up hover:text-up transition-colors"
                          >
                            <Check className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Cedolino allegato
                          </button>
                        ) : (
                          <span className="text-muted">Nessun cedolino</span>
                        )}
                        {(b.bonus > 0 || b.premio > 0) && (
                          <span className="text-warn">
                            bonus {eur(b.bonus + b.premio)}
                          </span>
                        )}
                        {b.tredicesima > 0 && (
                          <span>13ª</span>
                        )}
                        {b.quattordicesima > 0 && (
                          <span>14ª</span>
                        )}
                        {b.straordinari > 0 && (
                          <span className="text-accent-ink">
                            straordinari {eur(b.straordinari)}
                          </span>
                        )}
                        {b.auto && <span className="text-muted">generata</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setBustaEdit(b);
                        }}
                        title="Modifica"
                        aria-label="Modifica"
                        className="hidden sm:grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          eliminaBusta(b);
                        }}
                        title="Elimina"
                        aria-label="Elimina"
                        className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-down/10 hover:text-down"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="text-xs text-muted">
                    {m.futuro ? "—" : "tocca per inserire"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
