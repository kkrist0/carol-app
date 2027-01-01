import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import { conA, eur, fmtDate, labelMk, labelMkShort, todayISO } from "../../utils/helpers";
import { nelFondo } from "../../utils/tfr";
import { Card } from "../../components/ui/Card";
import { BtnGhost, BtnModifica } from "../../components/ui/Buttons";
import { Chip, EmptyState } from "../../components/ui/Typography";
import { ChartTip } from "../../components/charts/ChartTip";
import { Dettagli } from "../../components/ui/Dettagli";
import { ListRow } from "../../components/ui/ListRow";
import { StatGroup } from "../../components/ui/StatGroup";
import { AXIS, GRID, AXIS_Y } from "../../components/charts/chartTheme";

const STATI = { corso: ["in corso", "up"], finito: ["da ricevere", "warn"], chiuso: ["ricevuto", "muted"] };
const mesiMancanti = (mesi) => (mesi.length === 1 ? `Manca la busta di ${labelMk(mesi[0]).toLowerCase()}` : `Mancano ${mesi.length} buste, da ${labelMk(mesi[0]).toLowerCase()} ${conA(labelMk(mesi.at(-1)).toLowerCase())}`);
const conSegno = (v) => `${v >= 0 ? "+" : ""}${eur(v)}`;

/** Cifre affiancate dentro una scheda. voci: [[etichetta, cifra, nota, colore]] */
const Cifre = ({ voci }) => (
  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4">
    {voci.map(([nome, cifra, nota, tono = "text-ink"]) => (
      <div key={nome} className="min-w-0">
        <dt className="text-sm text-muted">{nome}</dt>
        <dd className={`mt-1 break-words text-body font-semibold tabular-nums ${tono}`}>{cifra}</dd>
        {nota && <dd className="mt-1 text-xs text-muted">{nota}</dd>}
      </div>
    ))}
  </dl>
);

function SchedaFondo({ fondo, onLettura }) {
  const { ultima, letture, inArrivo, versato, rendimento, mancanti } = fondo;
  return (
    <Card className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg text-ink">Fondo pensione</h2>
        <BtnGhost onClick={() => onLettura(null)}>Aggiorna valore</BtnGhost>
      </div>
      <Cifre
        voci={[
          ["Valore letto", ultima ? eur(ultima.valore) : "—", ultima ? `il ${fmtDate(ultima.data)}` : "ancora nessuno"],
          ["In arrivo", eur(inArrivo), ultima ? `versamenti dopo ${labelMk(ultima.finoA).toLowerCase()}` : "maturato finora"],
          ["Versato", versato === null || mancanti.length ? "—" : eur(versato), ultima && `fino ${conA(labelMk(ultima.finoA).toLowerCase())}`],
          ["Rendimento", rendimento === null ? "—" : conSegno(rendimento), rendimento !== null && "valore meno versato", rendimento === null ? "text-ink" : rendimento >= 0 ? "text-up" : "text-down"],
        ]}
      />
      {!ultima && <p className="mt-4 text-sm text-muted">Scrivi il valore che leggi sul sito del fondo: da lì l&apos;app ricava il rendimento.</p>}
      {mancanti.length > 0 && (
        <p className="mt-4 text-sm text-warn">
          {mesiMancanti(mancanti)}: il rendimento non si può calcolare. {mancanti.length === 1 ? "Aggiungila" : "Aggiungile"}, oppure scrivi il totale versato nell&apos;ultima lettura.
        </p>
      )}
      {letture.length > 0 && (
        <Dettagli label={`Valori letti (${letture.length})`} className="mt-2">
          <div className="divide-y divide-line">
            {[...letture].reverse().map((l) => (
              <ListRow key={l.id} title={fmtDate(l.data)} meta={`versamenti fino ${conA(labelMk(l.finoA).toLowerCase())}`} trailing={<span className="shrink-0 text-body font-semibold leading-5 tabular-nums text-ink">{eur(l.valore)}</span>} onClick={() => onLettura(l)} />
            ))}
          </div>
        </Dettagli>
      )}
    </Card>
  );
}

function SchedaAzienda({ azienda, onRicevuto }) {
  const { job, anni, ricevuti, chiuso, mancanti, stato, totale } = azienda;
  const nome = job?.azienda || "Contratto eliminato";
  const ultimo = anni.at(-1);
  const alFondo = nelFondo(job, "9999-12");
  const [etichetta, tono] = STATI[stato];
  return (
    <Card className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="min-w-0 break-words font-display text-lg text-ink">{nome}</h2>
          <Chip tone={tono}>{etichetta}</Chip>
        </div>
        {!chiuso && <BtnGhost onClick={() => onRicevuto(azienda, null)}>TFR ricevuto</BtnGhost>}
      </div>
      {!anni.length && <p className="mt-4 text-sm text-muted">Nessuna busta per questo contratto: se il TFR ti è stato pagato, registralo qui.</p>}
      {!chiuso && ultimo && (
        <Cifre
          voci={[
            [stato === "finito" ? "Da ricevere" : "In azienda", eur(totale), alFondo ? "maturato prima del fondo pensione" : "lordo"],
            [`TFR in azienda al 31/12/${ultimo.anno - 1}`, eur(ultimo.inizio)],
            ...(alFondo && !ultimo.quota ? [] : [[`Quota TFR ${ultimo.anno}`, eur(ultimo.quota)]]),
            [`Rivalutazione ${ultimo.anno}`, eur(ultimo.rivalutazione), "stima"],
          ]}
        />
      )}
      {azienda.incompleto && !nelFondo(job, azienda.mesi[0].mk) && (
        <p className="mt-4 text-sm text-warn">Mancano i mesi prima di {labelMk(azienda.mesi[0].mk).toLowerCase()}: apri una busta e scrivi il TFR in azienda al 31/12.</p>
      )}
      {job && mancanti.length > 0 && (
        <p className="mt-4 text-sm text-warn">{mesiMancanti(mancanti)}. Se dopo hai scritto il TFR in azienda al 31/12 il totale è giusto, ma la {mancanti.length === 1 ? "sua" : "loro"} quota compare come rivalutazione; altrimenti manca.</p>
      )}
      {ricevuti.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {ricevuti.map((e) => (
            <li key={`${e.id}-${e.tipo}`} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 text-sm">
                <p className="text-ink">{e.tipo === "anticipo" ? "Anticipo" : "Saldo"} {e.vecchia ? `di ${labelMk(e.mese).toLowerCase()}` : `del ${fmtDate(e.data)}`}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-muted">
                  <span>lordo {eur(e.lordo)}</span>
                  {e.netto !== null && <span>netto {eur(e.netto)}</span>}
                  {chiuso?.id === e.id && e.tipo === "liquidazione" && Math.abs(chiuso.conguaglio) >= 0.01 && <span>{conSegno(chiuso.conguaglio)} rispetto alla stima</span>}
                </p>
              </div>
              <BtnModifica nome={`il TFR ricevuto da ${nome}`} onClick={() => onRicevuto(azienda, e)} className="-mr-3" />
            </li>
          ))}
        </ul>
      )}
      {anni.length > 0 && (
        <Dettagli label="Anno per anno" className="mt-2">
          <div className="divide-y divide-line">
            {[...anni].reverse().map((r) => (
              <ListRow
                key={r.anno}
                title={r.anno}
                trailing={<span className="shrink-0 text-body font-semibold leading-5 tabular-nums text-ink">{eur(r.totale)}</span>}
                meta={<><span>quota {eur(r.quota)}</span><span>rivalutazione {eur(r.rivalutazione)}</span>{r.uscite > 0 && <span>ricevuto {eur(r.uscite)}</span>}</>}
              />
            ))}
          </div>
        </Dettagli>
      )}
    </Card>
  );
}

export function SezioneTfr({ st, onLettura, onRicevuto }) {
  const { tfr, tfrSerie } = st;
  const { fondo } = tfr;
  // anche un contratto finito senza buste: il TFR può essere stato pagato lo stesso
  const aziende = tfr.aziende.filter((a) => a.totale > 0 || a.ricevuti.length || (a.stato === "finito" && !a.mesi.length && !a.job.fondoDal));
  const anno = (tfrSerie.at(-1)?.mk || todayISO()).slice(0, 4); // a gennaio, prima della prima busta, resta quello appena chiuso
  const ricevuto = tfr.ricevuti.reduce((s, e) => s + e.lordo, 0);
  const daRicevere = aziende.reduce((s, a) => s + (a.stato === "finito" ? a.totale : 0), 0);
  if (!fondo && !aziende.length) {
    return <Card className="p-4 sm:p-6"><EmptyState text="Ancora nessun TFR: si calcola dalle buste paga, che trovi in Stipendio." /></Card>;
  }
  return (
    <div className="space-y-4">
      <StatGroup
        className={fondo ? undefined : "grid-cols-2 lg:grid-cols-3"}
        items={[
          ...(fondo ? [{ label: "TFR e fondo pensione", importo: tfr.totale, tone: "text-up" }, { label: "Nel fondo pensione", importo: fondo.totale, hint: "compresi i versamenti in arrivo" }] : []),
          { label: "In azienda", importo: tfr.inAzienda, hint: daRicevere > 0 ? `lordo, di cui ${eur(daRicevere)} da ricevere` : "al lordo delle tasse", tone: fondo ? undefined : "text-up" },
          ...(fondo ? [] : [{ label: `Maturato nel ${anno}`, importo: tfrSerie.filter((t) => t.mk.startsWith(anno)).reduce((s, t) => s + t.maturato, 0) }]),
          { label: "Già ricevuto", importo: ricevuto, hint: ricevuto > 0 ? "lordo" : "ancora niente" },
        ]}
      />

      {fondo && <SchedaFondo fondo={fondo} onLettura={onLettura} />}
      {aziende.map((a) => <SchedaAzienda key={a.id} azienda={a} onRicevuto={onRicevuto} />)}

      {tfrSerie.length > 0 && <Card className="p-4 sm:p-6">
        <h2 className="mb-4 font-display text-lg text-ink">Crescita{tfrSerie.length > 36 && " degli ultimi 36 mesi"}</h2>
        <div className="h-52 sm:h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart aria-label="TFR e fondo pensione nel tempo" data={tfrSerie.slice(-36)}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="mk" tickFormatter={labelMkShort} {...AXIS} minTickGap={20} />
              <YAxis {...AXIS_Y} width={48} />
              <Tooltip content={<ChartTip titolo={labelMk} />} />
              {fondo && <Area type="linear" stackId="1" dataKey="fondo" name="Fondo pensione" stroke="var(--accent)" strokeWidth={2.5} fill="var(--accent)" fillOpacity={0.12} />}
              <Area type="linear" stackId="1" dataKey="azienda" name="In azienda" stroke={fondo ? "var(--muted)" : "var(--accent)"} strokeWidth={2.5} fill={fondo ? "var(--muted)" : "var(--accent)"} fillOpacity={0.12} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        {fondo && (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {[["Fondo pensione", "var(--accent)"], ["In azienda", "var(--muted)"]].map(([nome, colore]) => (
              <li key={nome} className="flex items-center gap-2"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: colore }} />{nome}</li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted">
          La quota di ogni mese è la retribuzione divisa per 13,5, meno lo 0,5% per l&apos;INPS. La rivalutazione è stimata all&apos;1,5% l&apos;anno, tolte le tasse.
          Le cifre scritte nelle buste prendono il posto delle stime.
        </p>
      </Card>}
    </div>
  );
}
