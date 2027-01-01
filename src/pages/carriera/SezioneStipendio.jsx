import { useMemo, useState } from "react";
import { ChevronRight, Plus, Zap } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { eur, labelMk, pct, quanti, todayISO } from "../../utils/helpers";
import { lordoTotale, meseDaInserire, nettoTotale } from "../../utils/contratti";
import { Card } from "../../components/ui/Card";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { ChartTip } from "../../components/charts/ChartTip";
import { colonne } from "../../hooks/useCarriera";
import { ListRow } from "../../components/ui/ListRow";
import { Segmented } from "../../components/ui/Segmented";
import { StatGroup } from "../../components/ui/StatGroup";
import { Meter } from "../../components/ui/Meter";
import { AXIS, CURSOR, GRID, AXIS_Y, tinted } from "../../components/charts/chartTheme";

// gli stessi tre colori nel grafico e nella composizione
const NETTO = "var(--accent)";
const EXTRA = "var(--up)";
const TASSE = "var(--muted)";
const SERIE = [
  ["netto", "Stipendio netto", tinted(NETTO)],
  ["extra", "Extra netti", tinted(EXTRA)],
  ["tasse", "Tasse e contributi", tinted(TASSE)],
];

function RigaBusta({ mk, b, azienda, onClick }) {
  const dettagli = [
    b.id && lordoTotale(b) > 0 && `lordo ${eur(lordoTotale(b))}`,
    b.bonus > 0 && `bonus ${eur(b.bonus)}`,
    b.straordinari > 0 && `straordinari ${eur(b.straordinari)}`,
    b.tredicesima > 0 && `13ª ${eur(b.tredicesima)}`,
    b.quattordicesima > 0 && `14ª ${eur(b.quattordicesima)}`,
    b.auto && "compilata dall'app",
  ].filter(Boolean);
  return (
    <ListRow
      title={[labelMk(mk).split(" ")[0], azienda].filter(Boolean).join(" - ")}
      onClick={onClick}
      trailing={
        <span className="flex shrink-0 items-center gap-1">
          {b.id ? <span className="text-body font-semibold leading-5 tabular-nums text-ink">{eur(nettoTotale(b))}</span> : <span className="text-sm leading-5 text-muted">Da inserire</span>}
          <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
        </span>
      }
      meta={dettagli.length > 0 && dettagli.map((testo) => <span key={testo}>{testo}</span>)}
    />
  );
}

/** Buoni pasto e benefit: retribuzione che non arriva sul conto, quindi fuori da ogni altra cifra della pagina. */
function OltreStipendio({ oltre: { buoni, benefit }, anno, onBenefit }) {
  const riga = "flex items-baseline justify-between gap-3 text-body leading-5";
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="font-display text-lg text-ink">Oltre lo stipendio {anno}</h2>
      <div className="mt-4 space-y-6">
        {buoni && (
          <div>
            <p className={riga}><span className="min-w-0 text-ink">Buoni pasto</span><span className="shrink-0 font-semibold tabular-nums text-ink">{eur(buoni.valore)}</span></p>
            <p className="mt-1 text-sm text-muted">{quanti(buoni.numero, "buono ricevuto", "buoni ricevuti")}</p>
          </div>
        )}
        {benefit.map((b) => (
          <div key={b.job.id}>
            <p className={riga}><span className="min-w-0 break-words text-ink">{benefit.length > 1 ? `${b.nome} - ${b.job.azienda}` : b.nome}</span><span className="shrink-0 font-semibold tabular-nums text-ink">{eur(b.importo)}</span></p>
            <Meter className="mt-2 h-2" label={`${b.nome}: usati ${eur(b.usato)} di ${eur(b.importo)}`} max={b.importo} segments={[{ key: "usato", value: b.usato, color: NETTO }]} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">{b.usato > 0 ? `usati ${eur(b.usato)}, ` : ""}restano {eur(b.resta)}</p>
              <BtnGhost onClick={() => onBenefit(b)} aria-label={`Aggiorna ${b.nome}`}>Aggiorna</BtnGhost>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function SezioneStipendio({ st, anno, setBustaEdit, setGenOpen, onBenefit }) {
  const [vista, setVista] = useState("mensile");
  const { totale: t, confronto } = st;

  const datiGrafico = useMemo(() => (vista === "mensile"
    ? st.mesiAnno.map((m) => ({ nome: m.mese, ...colonne(m.busta) }))
    : st.perAnno.map((y) => ({ nome: y.anno, ...colonne(y.totale) }))), [vista, st]);

  const righe = st.mesiAnno.filter((m) => !m.futuro || m.buste.length).flatMap((m) => {
    // nel mese in cui cambi azienda le buste sono due: se ne manca una, si vede
    const cambio = m.buste.length && !m.futuro ? st.jobs.filter((j) => [j.assunzione, j.fine].some((d) => d?.startsWith(m.mk)) && !m.buste.some((b) => b.jobId === j.id)) : [];
    const piuDiUna = m.buste.length + cambio.length > 1;
    const voci = m.buste.length ? [...m.buste, ...cambio.map((j) => ({ mese: m.mk, jobId: j.id }))] : [{ mese: m.mk }];
    return voci.map((b) => <RigaBusta key={b.id || `${m.mk}-${b.jobId}`} mk={m.mk} b={b} azienda={piuDiUna && st.jobById[b.jobId]?.azienda} onClick={() => setBustaEdit(b)} />);
  });

  const buste = (
    <Card className="p-4 sm:p-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg text-ink">Buste paga {anno}</h2>
        <div className="flex flex-wrap gap-2">
          <BtnGhost onClick={() => setGenOpen(true)}>
            <Zap className="h-4 w-4" aria-hidden="true" />Compila l&apos;anno
          </BtnGhost>
          <BtnPrimary onClick={() => setBustaEdit({ mese: meseDaInserire(st.payslips, st.jobs, anno, todayISO()) })}>
            <Plus className="h-4 w-4" aria-hidden="true" />Aggiungi busta
          </BtnPrimary>
        </div>
      </div>
      <div className="divide-y divide-line">{righe}</div>
    </Card>
  );
  const oltre = st.oltre && <OltreStipendio oltre={st.oltre} anno={anno} onBenefit={onBenefit} />;
  if (!t) return <div className="space-y-4">{buste}{oltre}</div>;

  const lordo = lordoTotale(t);
  const netto = nettoTotale(t);
  const mensilita = t.tredicesima + t.quattordicesima;
  // due letture della stessa somma: il totale dei due gruppi è uguale
  const composizione = [
    ["Da dove arriva", [["Stipendio lordo", t.lordo, NETTO], ["Bonus e premi lordi", t.bonus, EXTRA], ["Straordinari lordi", t.straordinari, EXTRA], [t.alLordo > 0 ? "13ª e 14ª" : "13ª e 14ª nette", mensilita, EXTRA], ["Rimborsi spese", t.rimborsi, EXTRA]]],
    ["Dove va", [["Netto", netto, NETTO], ["Tasse e contributi", t.trattenute, TASSE]]],
  ];

  return (
    <div className="space-y-4">
      <StatGroup
        items={[
          { label: `Netto ${anno}`, value: eur(netto), hint: quanti(st.registrati, "mese registrato", "mesi registrati"), tone: "text-up" },
          { label: "Netto medio al mese", value: eur((netto - t.mensilitaNette) / st.registrati), hint: "13ª e 14ª escluse" },
          confronto
            ? { label: "Rispetto all’anno prima", value: `${confronto.crescita >= 0 ? "+" : "−"}${pct(Math.abs(confronto.crescita))}`, hint: `${confronto.mesi === 1 ? "stesso mese" : `stessi ${confronto.mesi} mesi`} del ${anno - 1}: ${eur(confronto.precedente)}`, tone: confronto.crescita >= 0 ? "text-up" : "text-down" }
            : { label: "Rispetto all’anno prima", value: "—", hint: `nessun mese in comune con il ${anno - 1}`, tone: "text-muted" },
          { label: "Tasse e contributi", value: eur(t.trattenute), hint: lordo > 0 && `${pct((t.trattenute / lordo) * 100, 0)} di ${eur(lordo)} lordi` },
        ]}
      />

      {buste}

      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <h2 className="font-display text-lg text-ink">
            {vista === "mensile" ? `Andamento ${anno}` : "Confronto tra anni"}
          </h2>
          <Segmented label="Vista del grafico" value={vista} onChange={setVista} options={[{ value: "mensile", label: "Mese per mese" }, { value: "anni", label: "Per anno" }]} />
        </div>
        <div className="h-56 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart aria-label="Stipendio netto, extra e tasse" data={datiGrafico}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="nome" {...AXIS} />
              <YAxis {...AXIS_Y} width={48} />
              <Tooltip content={<ChartTip />} cursor={CURSOR} />
              {SERIE.map(([key, name, color], i) => (
                // senza animazione: cambiando vista le barre vecchie restavano un paio di secondi sotto le etichette nuove
                <Bar key={key} dataKey={key} name={name} stackId="1" fill={color} stroke="var(--card)" maxBarSize={32} radius={i === SERIE.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {SERIE.map(([key, name, color]) => (
            <li key={key} className="flex items-center gap-2"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />{name}</li>
          ))}
        </ul>
        {vista === "anni" && (
          <div className="mt-2 divide-y divide-line">
            {[...st.perAnno].reverse().map((y) => (
              <ListRow
                key={y.anno}
                title={y.anno}
                trailing={<span className="shrink-0 text-body font-semibold leading-5 tabular-nums text-ink">{eur(nettoTotale(y.totale))}</span>}
                meta={<><span>lordo {eur(lordoTotale(y.totale))}</span><span>tasse e contributi {eur(y.totale.trattenute)}</span></>}
              />
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 font-display text-lg text-ink">Da cosa è composto il {anno}</h2>
        {composizione.map(([titolo, voci]) => (
          <section key={titolo} className="mt-4 first-of-type:mt-0">
            <h3 className="mb-2 text-sm font-semibold text-muted">{titolo}</h3>
            <div className="space-y-2">
              {voci.filter(([, v]) => v > 0).map(([l, v, c]) => (
                <div key={l}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-ink">{l}</span>
                    <span className="shrink-0 tabular-nums text-muted">{eur(v)}</span>
                  </div>
                  <Meter label={`${l}: ${eur(v)}`} max={netto + t.trattenute} segments={[{ key: l, value: v, color: c }]} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </Card>

      {oltre}
    </div>
  );
}
