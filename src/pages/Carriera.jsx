import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, FileText, Link2, Pencil, Plus, Trash2, X, Zap } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { eur, fmtDate, todayISO, monthKey, labelMk, parseMk, mkOf, uid } from "../utils/helpers";
import { cedoliniStore } from "../services/cedoliniStore";
import { Card } from "../components/ui/Card";
import { BtnPrimary, BtnGhost } from "../components/ui/Buttons";
import { Input, Select, Label } from "../components/ui/Forms";
import { Chip, EmptyState } from "../components/ui/Typography";
import Modal from "../components/ui/Modal";
import { MESI } from "../config/constants";
import { ChartTip } from "../components/charts/ChartTip";
import { Spinner } from "../components/ui/Spinner";
import { nettoTotale, quotaTfrAnnua, useCarrieraStats } from "../hooks/useCarriera";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { PeriodStepper } from "../components/ui/PeriodStepper";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, CURSOR, GRID } from "../components/charts/chartTheme";

export function CarrieraPage({ data, update, notify, setConfirmDlg }) {
  const [tab, setTab] = useState("stipendio");
  const [anno, setAnno] = useState(new Date().getFullYear());
  const [bustaEdit, setBustaEdit] = useState(null);
  const [jobEdit, setJobEdit] = useState(null);
  const [tfrEdit, setTfrEdit] = useState(null);
  const [genOpen, setGenOpen] = useState(false);
  const st = useCarrieraStats(data, anno);
  const jobAttivo = st.jobs.find((j) => !j.fine) || st.jobs[0];

  const salvaBusta = (b) => {
    update((d) => {
      if (!d.payslips) d.payslips = [];
      const i = d.payslips.findIndex((x) => x.id === b.id);
      if (i >= 0) d.payslips[i] = b;
      else d.payslips.push({ ...b, id: b.id || uid() });
      d.payslips.sort((a, x) => a.mese.localeCompare(x.mese));
      return d;
    });
    setBustaEdit(null);
    notify(`Busta paga di ${labelMk(b.mese).toLowerCase()} salvata`);
  };

  const eliminaBusta = (b) =>
    setConfirmDlg({
      msg: `Eliminare la busta paga di ${labelMk(b.mese).toLowerCase()}?`,
      onOk: () => {
        cedoliniStore.elimina(b.id);
        update((d) => {
          d.payslips = d.payslips.filter((x) => x.id !== b.id);
          return d;
        });
        notify("Busta paga eliminata");
      },
    });

  const generaAnno = ({ jobId, ral, mensilita, netto, sovrascrivi }) => {
    update((d) => {
      if (!d.payslips) d.payslips = [];
      const lordoMese = ral / mensilita;
      const oggi = new Date();
      for (let m = 0; m < 12; m++) {
        const mk = mkOf(anno, m);
        if (anno === oggi.getFullYear() && m > oggi.getMonth()) continue;
        const esistente = d.payslips.find((p) => p.mese === mk);
        if (esistente && !sovrascrivi) continue;
        if (esistente && !esistente.auto && !sovrascrivi) continue;
        const rec = {
          id: esistente?.id || uid(),
          jobId,
          mese: mk,
          auto: true,
          ral,
          lordo: Math.round(lordoMese * 100) / 100,
          netto: Math.round(netto * 100) / 100,
          tfr: 0,
          cedolino: esistente?.cedolino || null,
          bonus: 0,
          straordinari: 0,
          rimborsi: 0,
          premio: 0,
          tredicesima:
            mensilita >= 13 && m === 11 ? Math.round(netto * 100) / 100 : 0,
          quattordicesima:
            mensilita >= 14 && m === 5 ? Math.round(netto * 100) / 100 : 0,
          altre: 0,
          trattenute: 0,
          note: "Generata automaticamente",
        };
        if (esistente) Object.assign(esistente, rec);
        else d.payslips.push(rec);
      }
      d.payslips.sort((a, x) => a.mese.localeCompare(x.mese));
      return d;
    });
    setGenOpen(false);
    notify(`Mesi del ${anno} generati · puoi modificarli uno per uno`);
  };

  const salvaTfr = (t) => {
    update((d) => {
      if (!d.tfrEntries) d.tfrEntries = [];
      const i = d.tfrEntries.findIndex((x) => x.mese === t.mese);
      const rec = { ...t, id: t.id || uid(), manuale: true };
      if (i >= 0) d.tfrEntries[i] = rec;
      else d.tfrEntries.push(rec);
      d.tfrEntries.sort((a, x) => a.mese.localeCompare(x.mese));
      return d;
    });
    setTfrEdit(null);
    notify("Dato TFR aggiornato");
  };

  const salvaJob = (j) => {
    update((d) => {
      if (!d.jobs) d.jobs = [];
      const i = d.jobs.findIndex((x) => x.id === j.id);
      if (i >= 0) d.jobs[i] = j;
      else d.jobs.push({ ...j, id: j.id || uid() });
      return d;
    });
    setJobEdit(null);
    notify("Contratto salvato");
  };

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Lavoro" wide aside={<PeriodStepper label={anno} onPrev={() => setAnno((y) => y - 1)} onNext={() => setAnno((y) => y + 1)} />}>
        <Segmented label="Sezione" value={tab} onChange={setTab} options={[{ value: "stipendio", label: "Stipendio" }, { value: "tfr", label: "TFR" }, { value: "contratti", label: "Contratti" }]} />
      </PageHeader>
      <p className="mb-4 text-sm text-muted">Sezione informativa: non modifica conti e patrimonio.</p>

      {tab === "stipendio" && (
        <SezioneStipendio
          {...{
            st,
            anno,
            setBustaEdit,
            eliminaBusta,
            setGenOpen,
            jobAttivo,
          }}
        />
      )}
      {tab === "tfr" && <SezioneTfr {...{ st, anno, setTfrEdit }} />}
      {tab === "contratti" && (
        <SezioneContratti
          {...{ st, setJobEdit, setConfirmDlg, update, notify }}
        />
      )}

      <BustaModal
        open={!!bustaEdit}
        busta={bustaEdit}
        jobs={st.jobs}
        anno={anno}
        onClose={() => setBustaEdit(null)}
        onSave={salvaBusta}
        notify={notify}
      />
      <GeneraAnnoModal
        open={genOpen}
        anno={anno}
        jobs={st.jobs}
        jobAttivo={jobAttivo}
        onClose={() => setGenOpen(false)}
        onGenera={generaAnno}
      />
      <TfrModal
        open={!!tfrEdit}
        voce={tfrEdit}
        onClose={() => setTfrEdit(null)}
        onSave={salvaTfr}
      />
      <JobModal
        open={!!jobEdit}
        job={jobEdit}
        onClose={() => setJobEdit(null)}
        onSave={salvaJob}
      />
    </div>
  );
}

function SezioneStipendio({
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
            { label: `Lordo ${anno}`, value: eur(st.totLordo), hint: st.cur ? `media ${eur(st.mediaLordo)} al mese` : null },
            { label: "Netto medio", value: eur(st.mediaNetto), hint: "per mese registrato" },
            { label: "Rispetto all’anno prima", value: st.crescita != null ? `${st.crescita >= 0 ? "+" : ""}${st.crescita.toFixed(1)}%` : "—", hint: st.prec ? `${anno - 1}: ${eur(st.prec.Netto)}` : "nessun confronto", tone: st.crescita >= 0 ? "text-up" : "text-down" },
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

function SezioneTfr({ st, anno, setTfrEdit }) {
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

function SezioneContratti({ st, setJobEdit, setConfirmDlg, update, notify }) {
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-muted">
          {st.jobs.length} {st.jobs.length === 1 ? "contratto registrato" : "contratti registrati"}
        </p>
        <BtnPrimary onClick={() => setJobEdit({})}><Plus className="h-4 w-4" aria-hidden="true" />Contratto</BtnPrimary>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {st.jobs.map((j) => (
          <Card key={j.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold text-ink">{j.azienda}</h2>
                <p className="text-xs text-muted truncate">
                  {j.ruolo}
                  {j.livello ? `, ${j.livello}` : ""}
                  {j.ccnl ? `, ${j.ccnl}` : ""}
                </p>
              </div>
              {!j.fine && <Chip tone="up">in corso</Chip>}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
              <div>
                <p className="text-muted">RAL</p>
                <p className="text-ink tabular-nums">{eur(j.ral)}</p>
              </div>
              <div>
                <p className="text-muted">Mensilità</p>
                <p className="text-ink">{j.mensilita}</p>
              </div>
              <div>
                <p className="text-muted">Dal</p>
                <p className="text-ink">
                  {j.assunzione ? fmtDate(j.assunzione) : "—"}
                </p>
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setJobEdit(j)}
                className="min-h-11 pr-2 text-sm text-muted hover:text-ink"
              >
                Modifica
              </button>
              <button
                onClick={() =>
                  setConfirmDlg({
                    msg: `Eliminare il contratto con ${j.azienda}? Le buste paga restano.`,
                    onOk: () => {
                      update((d) => {
                        d.jobs = d.jobs.filter((x) => x.id !== j.id);
                        return d;
                      });
                      notify("Contratto eliminato");
                    },
                  })
                }
                className="min-h-11 px-2 text-sm text-muted hover:text-down"
              >
                Elimina
              </button>
            </div>
          </Card>
        ))}
        {!st.jobs.length && (
          <Card className="p-6 sm:col-span-2">
            <EmptyState text="Nessun contratto. Aggiungine uno per usare la generazione automatica dei mesi." />
          </Card>
        )}
      </div>
    </div>
  );
}

function CedolinoBox({ payslipId, valore, onChange, notify }) {
  const [drag, setDrag] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [errore, setErrore] = useState("");
  const [anteprima, setAnteprima] = useState(null);
  const [visore, setVisore] = useState(false);
  const inputRef = useRef(null);
  const [modoLink, setModoLink] = useState(valore?.tipo === "link");
  const [link, setLink] = useState(valore?.url || "");

  useEffect(() => {
  let vivo = true;
  let timer;

  if (valore?.tipo === "file" && payslipId) {
    cedoliniStore.leggi(payslipId).then((d) => {
      if (vivo) setAnteprima(d);
    });
  } else {
    timer = setTimeout(() => {
      if (vivo) setAnteprima(null);
    }, 0);
  }

  return () => {
    vivo = false;
    if (timer) clearTimeout(timer);
  };
}, [valore, payslipId]);

  const gestisciFile = async (file) => {
    if (!file) return;
    setErrore("");
    setCaricando(true);
    try {
      const meta = await cedoliniStore.salva(payslipId, file);
      onChange(meta);
      notify?.("Cedolino allegato su questo dispositivo");
    } catch (e) {
      setErrore(e.suggerimento ? `${e.message} ${e.suggerimento}` : e.message);
    }
    setCaricando(false);
  };

  const rimuovi = async () => {
    await cedoliniStore.elimina(payslipId);
    onChange(null);
    setAnteprima(null);
    setLink("");
  };

  const vuoto = !valore;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
        <label className="text-xs text-muted">
          Cedolino
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModoLink((v) => !v)}
            className="text-xs text-accent-ink hover:text-accent-ink transition-colors"
          >
            {modoLink ? "carica un file" : "usa un link"}
          </button>
        </div>
      </div>

      {modoLink ? (
        <div className="flex gap-2">
          <Input
            placeholder="https://..."
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <BtnGhost
            onClick={() => {
              const u = link.trim();
              if (u) {
                onChange({ tipo: "link", url: u, nome: "Cedolino" });
                notify?.("Collegamento salvato");
              }
            }}
          >
            Salva
          </BtnGhost>
        </div>
      ) : vuoto ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            gestisciFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-[10px] border border-dashed p-4 text-center cursor-pointer transition-all ${
            drag
              ? "border-accent bg-accent-soft"
              : "border-edge hover:border-edge hover:bg-field-muted"
          }`}
        >
          {caricando ? (
            <span className="flex items-center justify-center gap-2 text-xs text-muted">
              <Spinner size={14} />
              Carico il file…
            </span>
          ) : (
            <>
              <p className="text-sm text-ink">Trascina qui il cedolino</p>
              <p className="text-xs text-muted mt-0.5">
                PDF o immagine, oppure tocca per sceglierlo
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-[10px] bg-raised border border-line p-3 flex items-center gap-3">
          <span className="w-11 h-11 rounded-lg grid place-items-center text-lg shrink-0 overflow-hidden bg-raised border border-line">
            {anteprima?.mime?.startsWith("image/") ? (
              <img
                src={cedoliniStore.dataUrl(anteprima)}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : valore.tipo === "link" ? (
              <Link2 className="h-5 w-5 text-muted" aria-hidden="true" />
            ) : (
              <FileText className="h-5 w-5 text-muted" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink truncate">
              {valore.nome || "Cedolino"}
            </p>
            <p className="text-xs text-muted">
              {valore.tipo === "link"
                ? "collegamento esterno"
                : anteprima
                ? `${(anteprima.dimensione / 1024).toFixed(
                    0
                  )} KB, solo su questo dispositivo`
                : "in caricamento…"}
            </p>
          </div>
          <div className="flex gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setVisore(true)}
              className="px-2.5 py-1.5 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
            >
              Apri
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
            >
              Sostituisci
            </button>
            <button
              type="button"
              onClick={rimuovi}
              aria-label="Togli il cedolino"
              className="grid h-9 w-9 place-items-center rounded-full text-muted hover:text-down"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        className="hidden"
        onChange={(e) => {
          gestisciFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {errore && <p className="text-xs text-warn mt-1.5">{errore}</p>}
      {!modoLink && vuoto && (
        <p className="text-xs text-muted mt-1.5">
          Il file resta in locale su questo dispositivo; in alternativa puoi collegare un URL esterno.
        </p>
      )}
      {visore && (
        <VisoreCedolino
          valore={valore}
          dati={anteprima}
          onClose={() => setVisore(false)}
        />
      )}
    </div>
  );
}

export function VisoreCedolino({ valore, dati, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const drag = useRef(null);

  const isImg =
    dati?.mime?.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(valore?.nome || "");
  const src =
    valore?.tipo === "link"
      ? valore.url
      : dati
      ? cedoliniStore.dataUrl(dati)
      : null;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const scarica = () => {
    if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = valore.nome || "cedolino";
    a.target = valore.tipo === "link" ? "_blank" : "";
    a.rel = "noreferrer";
    a.click();
  };

  const handleMouseDown = (e) => {
      if (isImg && zoom > 1) {
        drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
        setIsDragging(true);
      }
    };

    const handleMouseMove = (e) => {
      if (drag.current) {
        setPos({
          x: e.clientX - drag.current.x,
          y: e.clientY - drag.current.y,
        });
      }
    };

    const handleMouseUp = () => {
      drag.current = null;
      setIsDragging(false);
    };

    const handleMouseLeave = () => {
      drag.current = null;
      setIsDragging(false);
    };

  return createPortal(
    <div
      className="theme-dark-surface fixed inset-0 z-118 flex flex-col"
      style={{ background: "rgba(20,20,23,.98)", animation: "fadeIn .2s both" }}
    >
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line shrink-0"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <p className="text-sm text-ink truncate min-w-0">
          {valore?.nome || "Cedolino"}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          {isImg && (
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="w-9 h-9 rounded-full bg-raised border border-line text-ink hover:bg-field-muted transition-all"
              >
                −
              </button>
              <span className="text-xs text-muted w-12 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(5, z + 0.25))}
                className="w-9 h-9 rounded-full bg-raised border border-line text-ink hover:bg-field-muted transition-all"
              >
                +
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPos({ x: 0, y: 0 });
                }}
                className="px-2.5 h-9 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
              >
                Adatta
              </button>
            </div>
          )}
          <button
            onClick={scarica}
            className="hidden sm:block px-3 h-9 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
          >
            Scarica
          </button>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="grid h-11 w-11 place-items-center rounded-full border border-edge bg-field-muted text-ink sm:h-9 sm:w-9"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        className="flex-1 min-h-0 overflow-hidden grid place-items-center p-3"
        onWheel={(e) => {
          if (isImg) {
            e.preventDefault();
            setZoom((z) =>
              Math.max(0.5, Math.min(5, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
            );
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      >
        {!src ? (
          <p>Caricamento...</p>
        ) : isImg ? (
          <img
            src={src}
            alt="Cedolino"
            draggable={false}
            style={{
              transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom})`,
              cursor: zoom > 1 ? (isDragging ? "grabbing" : "grab") : "default",
              transition: isDragging ? "none" : "transform .18s ease", // <--- Usa lo stato
            }}
            className="max-w-full max-h-full object-contain select-none rounded-lg"
          />
        ) : (
          <iframe title="Cedolino" src={src} className="..." />
        )}
      </div>
      <div
        className="sm:hidden shrink-0 border-t border-line px-3 pt-2.5 flex items-center gap-2"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.625rem)",
        }}
      >
        {isImg && (
          <>
            <button
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="w-12 h-11 rounded-full bg-raised border border-line text-ink text-lg active:scale-95 transition-all"
            >
              −
            </button>
            <span className="text-xs text-muted w-12 text-center tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(5, z + 0.25))}
              className="w-12 h-11 rounded-full bg-raised border border-line text-ink text-lg active:scale-95 transition-all"
            >
              +
            </button>
          </>
        )}
        <button
          onClick={scarica}
          className="flex-1 h-11 rounded-full bg-raised border border-line text-sm text-ink active:scale-95 transition-all"
        >
          Scarica
        </button>
        <button
          onClick={onClose}
          className="h-11 flex-1 rounded-full bg-accent text-sm font-semibold text-on-accent"
        >
          Chiudi
        </button>
      </div>
      <p className="hidden sm:block text-xs text-muted text-center py-2 shrink-0">
        {isImg
          ? "Rotella per zoomare, trascina per spostare"
          : "Se il PDF non compare, usa Scarica per aprirlo"}
      </p>
    </div>,
    document.body
  );
}

function BustaModal({ open, busta, jobs, anno, onClose, onSave, notify }) {
  const [f, setF] = useState(null);
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
  if (!open) {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowExtra(false);
    return;
  }
  const timer = setTimeout(() => {
    const b = busta || {};
    
    setF({
      id: b.id || uid(),
      jobId: b.jobId || jobs[0]?.id || "",
      mese: b.mese || mkOf(anno, new Date().getMonth()),
      ral: b.ral ?? "",
      tfr: b.tfr ?? "",
      cedolino: b.cedolino || null,
      lordo: b.lordo ?? "",
      netto: b.netto ?? "",
      bonus: b.bonus ?? "",
      straordinari: b.straordinari ?? "",
      rimborsi: b.rimborsi ?? "",
      premio: b.premio ?? "",
      tredicesima: b.tredicesima ?? "",
      quattordicesima: b.quattordicesima ?? "",
      altre: b.altre ?? "",
      trattenute: b.trattenute ?? "",
      note: b.note || "",
      auto: false,
    });
    if (
      b.bonus ||
      b.straordinari ||
      b.rimborsi ||
      b.tredicesima ||
      b.quattordicesima
    ) {
      setShowExtra(true);
    }
  }, 0);
  return () => clearTimeout(timer);
}, [open, busta, jobs, anno]);

  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (v) => Number(v) || 0;

  const nettoCalcolato = num(f.lordo) - num(f.trattenute);
  const totale =
    nettoCalcolato +
    num(f.bonus) +
    num(f.straordinari) +
    num(f.rimborsi) +
    num(f.premio) +
    num(f.tredicesima) +
    num(f.quattordicesima) +
    num(f.altre);

  const { y, m } = parseMk(f.mese);

  const campo = (k, label) => (
    <div key={k}>
      <Label>{label}</Label>
      <Input
        type="number"
        inputMode="decimal"
        step="0.01"
        required={k === "lordo"}
        min={k === "lordo" ? "0" : undefined}
        placeholder="0,00"
        value={f[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        busta?.id ? `Busta paga · ${labelMk(f.mese)}` : "Nuova busta paga"
      }
      wide
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Mese</Label>
            <Select
              value={m}
              onChange={(e) => set("mese", mkOf(y, Number(e.target.value)))}
            >
              {MESI.map((l, i) => (
                <option key={i} value={i}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Anno</Label>
            <Select
              value={y}
              onChange={(e) => set("mese", mkOf(Number(e.target.value), m))}
            >
              {Array.from(
                { length: 12 },
                (_, i) => new Date().getFullYear() - 8 + i
              ).map((yy) => (
                <option key={yy} value={yy}>
                  {yy}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {jobs.length > 1 && (
          <div>
            <Label>Contratto</Label>
            <Select
              value={f.jobId}
              onChange={(e) => set("jobId", e.target.value)}
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.azienda} · {j.ruolo}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label>RAL del periodo</Label>
          <Input
            type="number"
            inputMode="decimal"
            placeholder="es. 34000"
            value={f.ral}
            onChange={(e) => set("ral", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {campo("lordo", "Stipendio lordo")}
          {campo("trattenute", "Trattenute")}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            {campo("tfr", "TFR maturato nel mese")}
            <p className="text-xs text-muted mt-1 leading-tight">
              Se vuoto, calcolato in automatico.
            </p>
          </div>
          <div>
            <Label>Note</Label>
            <Input
              placeholder="es. permessi non retribuiti"
              value={f.note}
              onChange={(e) => set("note", e.target.value)}
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowExtra(!showExtra)}
            className="flex items-center gap-2 text-xs text-muted hover:text-ink transition-colors w-full text-left outline-none"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${showExtra ? "" : "-rotate-90"}`} aria-hidden="true" />
            Voci aggiuntive
          </button>

          <div
            className={`grid transition-all duration-600 ease-in-out ${
              showExtra
                ? "grid-rows-[1fr] opacity-100 mt-3"
                : "grid-rows-[0fr] opacity-0 mt-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="grid grid-cols-2 gap-3 pb-1">
                {campo("bonus", "Bonus")}
                {campo("straordinari", "Straordinari")}
                {campo("rimborsi", "Rimborso spese")}
                {campo("tredicesima", "Tredicesima")}
                {campo("quattordicesima", "Quattordicesima")}
              </div>
            </div>
          </div>
        </div>

        <CedolinoBox
          payslipId={f.id}
          valore={f.cedolino}
          onChange={(c) => set("cedolino", c)}
          notify={notify}
        />

        <div className="rounded-[10px] bg-raised border border-line p-3 flex items-center justify-between">
          <span className="text-xs text-muted">
            Totale percepito nel mese
          </span>
          <span className="font-display text-lg text-up tabular-nums">
            {eur(totale)}
          </span>
        </div>
      </div>

      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() =>
            onSave({
              id: f.id,
              jobId: f.jobId,
              mese: f.mese,
              auto: false,
              note: f.note,
              ral: num(f.ral),
              tfr: num(f.tfr),
              cedolino: f.cedolino,
              lordo: num(f.lordo),
              netto: nettoCalcolato,
              bonus: num(f.bonus),
              straordinari: num(f.straordinari),
              rimborsi: num(f.rimborsi),
              premio: num(f.premio),
              tredicesima: num(f.tredicesima),
              quattordicesima: num(f.quattordicesima),
              altre: num(f.altre),
              trattenute: num(f.trattenute),
            })
          }
        >
          {busta?.id ? "Salva modifiche" : "Aggiungi"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}

function GeneraAnnoModal({ open, anno, jobs, jobAttivo, onClose, onGenera }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const handle = requestAnimationFrame(() => {
    const j = jobAttivo || jobs[0];
    setF({
      jobId: j?.id || "",
      ral: j?.ral || "",
      mensilita: j?.mensilita || 14,
      netto: j?.netto || "",
      sovrascrivi: false,
    });
  });
  return () => cancelAnimationFrame(handle);
}, [open, jobAttivo, jobs]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const lordoMese = (Number(f.ral) || 0) / (Number(f.mensilita) || 1);
  return (
    <Modal open={open} onClose={onClose} title={`Genera i mesi del ${anno}`}>
      <p className="text-xs text-muted mb-4">
        Crea in un colpo solo le buste paga dell'anno. Restano tutte modificabili:
        quelle che hai già inserito a mano non vengono toccate.
      </p>
      <div className="space-y-3">
        {jobs.length > 1 && (
          <div>
            <Label>Contratto</Label>
            <Select
              value={f.jobId}
              onChange={(e) => set("jobId", e.target.value)}
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.azienda}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>RAL</Label>
            <Input
              required
              min="0.01"
              step="0.01"
              type="number"
              inputMode="decimal"
              placeholder="es. 34000"
              value={f.ral}
              onChange={(e) => set("ral", e.target.value)}
            />
          </div>
          <div>
            <Label>Mensilità</Label>
            <Select
              value={f.mensilita}
              onChange={(e) => set("mensilita", Number(e.target.value))}
            >
              {[12, 13, 14, 15, 16].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label>Netto medio mensile</Label>
          <Input
            type="number"
            inputMode="decimal"
            placeholder="es. 1850"
            value={f.netto}
            onChange={(e) => set("netto", e.target.value)}
          />
        </div>
        <div className="rounded-[10px] bg-raised border border-line p-3 text-xs text-muted space-y-1">
          <div className="flex justify-between">
            <span>Lordo per mensilità</span>
            <b className="text-ink tabular-nums">{eur(lordoMese)}</b>
          </div>
          {Number(f.mensilita) >= 13 && (
            <div className="flex justify-between">
              <span>Tredicesima a dicembre</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
          {Number(f.mensilita) >= 14 && (
            <div className="flex justify-between">
              <span>Quattordicesima a giugno</span>
              <b className="text-ink tabular-nums">
                {eur(Number(f.netto) || 0)}
              </b>
            </div>
          )}
        </div>
        <button
          onClick={() => set("sovrascrivi", !f.sovrascrivi)}
          className={`w-full flex items-center gap-3 p-3 rounded-[10px] border transition-all ${
            f.sovrascrivi
              ? "bg-down/10 border-down/40"
              : "bg-raised border-line"
          }`}
        >
          <span
            className={`w-10 rounded-full transition-all relative shrink-0 ${
              f.sovrascrivi ? "bg-down" : "bg-field-muted"
            }`}
            style={{ height: 22 }}
          >
            <span
              className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white transition-all ${
                f.sovrascrivi ? "left-5.5" : "left-0.5"
              }`}
            />
          </span>
          <span className="text-xs text-ink text-left">
            Sovrascrivi anche i mesi che ho modificato a mano
          </span>
        </button>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() => {
            if (Number(f.ral) > 0)
              onGenera({
                ...f,
                ral: Number(f.ral),
                mensilita: Number(f.mensilita),
                netto: Number(f.netto) || 0,
              });
          }}
        >
          Genera {anno}
        </BtnPrimary>
      </div>
    </Modal>
  );
}

function TfrModal({ open, voce, onClose, onSave }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const timer = setTimeout(() => {
    const v = voce || {};
    setF({
      mese: v.mese || monthKey(new Date()),
      maturato: v.maturato ?? "",
      rivalutazione: v.rivalutazione ?? "",
      anticipo: v.anticipo ?? "",
      liquidazione: v.liquidazione ?? "",
      note: v.note || "",
    });
  }, 0);
  return () => clearTimeout(timer);
}, [open, voce]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const { y, m } = parseMk(f.mese);
  return (
    <Modal open={open} onClose={onClose} title="TFR del mese">
      <p className="text-xs text-muted mb-4">
        Quello che scrivi qui sostituisce il calcolo automatico per questo mese.
      </p>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Mese</Label>
            <Select
              value={m}
              onChange={(e) => set("mese", mkOf(y, Number(e.target.value)))}
            >
              {MESI.map((l, i) => (
                <option key={i} value={i}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Anno</Label>
            <Select
              value={y}
              onChange={(e) => set("mese", mkOf(Number(e.target.value), m))}
            >
              {Array.from(
                { length: 12 },
                (_, i) => new Date().getFullYear() - 8 + i
              ).map((yy) => (
                <option key={yy} value={yy}>
                  {yy}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div
          className="grid grid-cols-2 gap-3"
          data-modal-invalid={String(![f.maturato, f.rivalutazione, f.anticipo, f.liquidazione].some((value) => String(value).trim()))}
          data-modal-message="Inserisci almeno un importo relativo al TFR."
        >
          <div>
            <Label>Maturato</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.maturato}
              onChange={(e) => set("maturato", e.target.value)}
            />
          </div>
          <div>
            <Label>Rivalutazione</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.rivalutazione}
              onChange={(e) => set("rivalutazione", e.target.value)}
            />
          </div>
          <div>
            <Label>Anticipo richiesto</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.anticipo}
              onChange={(e) => set("anticipo", e.target.value)}
            />
          </div>
          <div>
            <Label>Liquidazione</Label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={f.liquidazione}
              onChange={(e) => set("liquidazione", e.target.value)}
            />
          </div>
        </div>
        <div>
          <Label>Note</Label>
          <Input
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="es. anticipo per acquisto casa"
          />
        </div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() =>
            onSave({
              mese: f.mese,
              maturato: Number(f.maturato) || 0,
              rivalutazione: Number(f.rivalutazione) || 0,
              anticipo: Number(f.anticipo) || 0,
              liquidazione: Number(f.liquidazione) || 0,
              note: f.note,
            })
          }
        >
          Salva
        </BtnPrimary>
      </div>
    </Modal>
  );
}

function JobModal({ open, job, onClose, onSave }) {
  const [f, setF] = useState(null);
  useEffect(() => {
  if (!open) return;
  const timer = setTimeout(() => {
    const j = job || {};
    setF({
      id: j.id,
      azienda: j.azienda || "",
      ruolo: j.ruolo || "",
      ccnl: j.ccnl || "",
      livello: j.livello || "",
      assunzione: j.assunzione || todayISO(),
      fine: j.fine || "",
      ral: j.ral ?? "",
      mensilita: j.mensilita ?? 13,
      netto: j.netto ?? "",
      lordo: j.lordo ?? "",
      tfrInAzienda: j.tfrInAzienda !== false,
      note: j.note || "",
    });
  }, 0);
  return () => clearTimeout(timer);
}, [open, job]);
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const ralNum = Number(f.ral) || 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={f.id ? "Modifica contratto" : "Nuovo contratto"}
      wide
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label>Azienda</Label>
            <Input
              required
              data-modal-invalid={String(!f.azienda.trim())}
              value={f.azienda}
              onChange={(e) => set("azienda", e.target.value)}
              placeholder="es. Reply"
            />
          </div>
          <div>
            <Label>Ruolo</Label>
            <Input
              required
              data-modal-invalid={String(!f.ruolo.trim())}
              value={f.ruolo}
              onChange={(e) => set("ruolo", e.target.value)}
              placeholder="es. Full Stack Developer"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>CCNL</Label>
            <Input
              value={f.ccnl}
              onChange={(e) => set("ccnl", e.target.value)}
              placeholder="es. Metalmeccanico"
            />
          </div>
          <div>
            <Label>Livello</Label>
            <Input
              value={f.livello}
              onChange={(e) => set("livello", e.target.value)}
              placeholder="es. D2"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Assunzione</Label>
            <Input
              type="date"
              value={f.assunzione}
              onChange={(e) => set("assunzione", e.target.value)}
            />
          </div>
          <div>
            <Label>Fine (se conclusa)</Label>
            <Input
              type="date"
              value={f.fine}
              onChange={(e) => set("fine", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <Label>RAL</Label>
            <Input
              type="number"
              value={f.ral}
              onChange={(e) => set("ral", e.target.value)}
              placeholder="30000"
            />
          </div>
          <div>
            <Label>Mensilità</Label>
            <Select
              value={f.mensilita}
              onChange={(e) => set("mensilita", Number(e.target.value))}
            >
              {[12, 13, 14, 15, 16].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Netto mensile</Label>
            <Input
              type="number"
              value={f.netto}
              onChange={(e) => set("netto", e.target.value)}
              placeholder="1650"
            />
          </div>
          <div>
            <Label>Lordo mensile</Label>
            <Input
              type="number"
              value={f.lordo}
              onChange={(e) => set("lordo", e.target.value)}
              placeholder="2300"
            />
          </div>
        </div>
        {ralNum > 0 && (
          <p className="text-xs text-muted">
            Accantonamento TFR stimato:{" "}
            <b className="text-up">{eur(quotaTfrAnnua(ralNum))}</b>{" "}
            l'anno, circa {eur(quotaTfrAnnua(ralNum) / 12)} al mese.
          </p>
        )}
        <button
          onClick={() => set("tfrInAzienda", !f.tfrInAzienda)}
          className={`w-full flex items-center gap-3 p-3 rounded-[10px] border transition-all ${
            f.tfrInAzienda
              ? "bg-accent-soft border-accent"
              : "bg-raised border-line"
          }`}
        >
          <span
            className={`w-10 rounded-full transition-all relative shrink-0 ${
              f.tfrInAzienda
                ? "bg-accent"
                : "bg-field-muted"
            }`}
            style={{ height: 22 }}
          >
            <span
              className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white transition-all ${
                f.tfrInAzienda ? "left-5.5" : "left-0.5"
              }`}
            />
          </span>
          <span className="text-sm text-ink text-left">
            TFR lasciato in azienda (se destinato a un fondo pensione,
            disattiva)
          </span>
        </button>
        <div>
          <Label>Note</Label>
          <Input
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            placeholder="benefit, welfare, smart working…"
          />
        </div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() => {
            if (!f.azienda.trim() || !f.ruolo.trim()) return;
            onSave({
              ...f,
              id: f.id || uid(),
              azienda: f.azienda.trim(),
              ruolo: f.ruolo.trim(),
              ral: Number(f.ral) || 0,
              netto: Number(f.netto) || 0,
              lordo: Number(f.lordo) || 0,
            });
          }}
        >
          {f.id ? "Salva" : "Aggiungi"}
        </BtnPrimary>
      </div>
    </Modal>
  );
};
