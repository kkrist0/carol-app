import { useState, useMemo } from "react";
import { Check, ChevronRight, Plus, Zap } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { eur, labelMk, mkOf, pct } from "../../utils/helpers";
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

const SERIE = [
  ["nettoBase", "Netto base", "var(--up)"],
  ["nettoExtra", "Extra netti", "var(--warn)"],
  ["trattExtra", "Trattenute su extra", "var(--muted)"],
  ["trattBase", "Trattenute base", "var(--down)"],
];

export function SezioneStipendio({
  st,
  anno,
  setBustaEdit,
  setGenOpen,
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

  // il lordo non contiene mensilità extra e premi: la composizione li tiene separati
  const somma = (k) => st.conDati.reduce((s, x) => s + (x.busta[k] || 0), 0);
  const mensilita = somma("tredicesima") + somma("quattordicesima") + somma("altre");
  const nettoBase = st.totLordo - st.tasseStimate;
  const composizione = [
    ["Dentro il lordo", [["Netto in busta", nettoBase, "var(--up)"], ["Tasse e contributi", st.tasseStimate, "var(--down)"]]],
    ["In più, fuori dal lordo", [["Mensilità extra", mensilita, "var(--warn)"], ["Bonus e premi", st.totBonus, "var(--warn)"], ["Straordinari", st.totStraordinari, "var(--accent)"], ["Rimborsi spese", st.totRimborsi, "var(--muted)"]]],
  ];

  return (
    <div>
      <div className="mb-4">
        <StatGroup
          items={[
            { label: `Totale percepito ${anno}`, value: eur(st.totNetto), hint: `${st.conDati.length} mesi registrati`, tone: "text-up" },
            { label: `Lordo ${anno}`, value: eur(st.totLordo), hint: st.conDati.length ? `media ${eur(st.mediaLordo)} al mese, extra esclusi` : null },
            { label: "Netto medio", value: eur(st.mediaNetto), hint: "per mese registrato" },
            { label: "Rispetto all’anno prima", value: st.confronto ? `${st.confronto.crescita >= 0 ? "+" : ""}${pct(st.confronto.crescita)}` : "—", hint: st.confronto ? `${st.confronto.mesi === 1 ? "stesso mese" : `stessi ${st.confronto.mesi} mesi`} del ${anno - 1}: ${eur(st.confronto.precedente)}` : "nessun mese in comune", tone: !st.confronto || st.confronto.crescita >= 0 ? "text-up" : "text-down" },
            { label: "Bonus e premi", value: eur(st.totBonus), hint: st.mediaBonus > 0 ? `media ${eur(st.mediaBonus)} quando c’è` : "nessuno quest’anno" },
            { label: "Straordinari", value: eur(st.totStraordinari), hint: st.totRimborsi > 0 ? `+ ${eur(st.totRimborsi)} di rimborsi` : "nessun rimborso" },
            { label: "Tasse e contributi stimati", value: eur(st.tasseStimate), hint: `circa il ${pct(st.aliquota, 0)} del lordo`, tone: "text-down" },
            { label: "TFR maturato nell’anno", value: eur(st.tfrMaturatoAnno), hint: `totale ${eur(st.tfrTotale)}` },
          ]}
        />
      </div>

      <Card className="p-4 sm:p-6 mb-4">
        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <h2 className="font-display text-lg text-ink">
            {vista === "mensile" ? `Andamento ${anno}` : "Confronto tra anni"}
          </h2>
          <Segmented label="Vista del grafico" value={vista} onChange={setVista} options={[{ value: "mensile", label: "Mese per mese" }, { value: "anni", label: "Per anno" }]} />
        </div>
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vista === "mensile" ? chartDataMesi : chartDataAnni}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey={vista === "mensile" ? "mese" : "anno"} {...AXIS} />
              <YAxis {...AXIS} width={48} />
              <Tooltip content={<ChartTip />} cursor={CURSOR} />
              {SERIE.map(([key, name, color], i) => (
                <Bar key={key} dataKey={key} name={name} stackId="1" fill={color} maxBarSize={32} radius={i === SERIE.length - 1 ? [4, 4, 0, 0] : 0} animationDuration={800} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {SERIE.map(([key, name, color]) => (
            <li key={key} className="flex items-center gap-2"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />{name}</li>
          ))}
        </ul>
      </Card>

      <Card className="p-4 sm:p-6 mb-4">
        <h2 className="mb-4 font-display text-lg text-ink">
          Da cosa è composto il {anno}
        </h2>
        {st.totLordo === 0 ? (
          <EmptyState text="Nessuna busta paga registrata per quest'anno." />
        ) : composizione.map(([titolo, voci]) => voci.some(([, v]) => v > 0) && (
          <section key={titolo} className="mt-4 first-of-type:mt-0">
            <h3 className="mb-2 text-sm font-semibold text-muted">{titolo}</h3>
            <div className="space-y-2">
              {voci.filter(([, v]) => v > 0).map(([l, v, c]) => (
                <div key={l}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ink">{l}</span>
                    <span className="shrink-0 tabular-nums text-muted">{eur(v)}</span>
                  </div>
                  <Meter label={`${l}: ${eur(v)}`} max={st.totLordo} segments={[{ key: l, value: v, color: c }]} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </Card>

      {cedolinoAperto && (
        <VisoreCedolino
          valore={cedolinoAperto.valore}
          dati={cedolinoAperto.dati}
          onClose={() => setCedolinoAperto(null)}
        />
      )}

      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <h2 className="font-display text-lg text-ink">Buste paga {anno}</h2>
          <div className="flex gap-2">
            <BtnGhost onClick={() => setGenOpen(true)}>
              <Zap className="h-4 w-4" aria-hidden="true" />Genera anno
            </BtnGhost>
            <BtnPrimary
              onClick={() =>
                setBustaEdit({ mese: mkOf(anno, new Date().getMonth()) })
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />Mese
            </BtnPrimary>
          </div>
        </div>
        <div className="divide-y divide-line">
          {st.mesiAnno.map((m) => {
            const b = m.busta;
            const nome = labelMk(m.mk).split(" ")[0];
            return (
              <div key={m.mk} className={`relative flex items-center gap-3 rounded-xl px-2 py-3 ${m.futuro ? "opacity-40" : "hover:bg-field-muted"}`}>
                {!m.futuro && (
                  <button type="button" onClick={() => setBustaEdit(b || { mese: m.mk })} aria-label={b ? `Modifica la busta di ${nome}` : `Inserisci la busta di ${nome}`} className="absolute inset-0 rounded-xl" />
                )}
                <span className="w-16 shrink-0 text-sm text-ink sm:w-24">{nome}</span>
                {b ? (
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink">
                      <span className="whitespace-nowrap">
                        <span className="mr-2 text-xs text-muted">Netto:</span>
                        <b className="font-display text-base tabular-nums">{eur(nettoTotale(b))}</b>
                      </span>
                      {b.lordo > 0 && <span className="whitespace-nowrap text-xs text-muted">lordo {eur(b.lordo)}</span>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      {b.cedolino ? (
                        <button type="button" onClick={() => apriCedolino(b)} className="relative min-h-6 text-up">
                          <Check className="mr-1 inline h-4 w-4" aria-hidden="true" />Cedolino allegato
                        </button>
                      ) : (
                        <span className="text-muted">Nessun cedolino</span>
                      )}
                      {(b.bonus > 0 || b.premio > 0) && <span className="text-warn">bonus {eur(b.bonus + b.premio)}</span>}
                      {b.tredicesima > 0 && <span>13ª</span>}
                      {b.quattordicesima > 0 && <span>14ª</span>}
                      {b.straordinari > 0 && <span className="text-accent-ink">straordinari {eur(b.straordinari)}</span>}
                      {b.auto && <span className="text-muted">generata</span>}
                    </p>
                  </div>
                ) : (
                  <span className="min-w-0 flex-1 text-xs text-muted">{m.futuro ? "—" : "Da inserire"}</span>
                )}
                {!m.futuro && <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
