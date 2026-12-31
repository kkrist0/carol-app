import { useState } from "react";
import { labelMk, todayISO, uid } from "../utils/helpers";
import { cents } from "../utils/finance";
import { contrattoInCorso, mesiDaGenerare, nettoTotale, useCarrieraStats } from "../hooks/useCarriera";
import { PageHeader } from "../components/ui/PageHeader";
import { Card } from "../components/ui/Card";
import { BtnPrimary } from "../components/ui/Buttons";
import { EmptyState } from "../components/ui/Typography";
import { Segmented } from "../components/ui/Segmented";
import { PeriodStepper } from "../components/ui/PeriodStepper";
import { SezioneStipendio } from "./carriera/SezioneStipendio";
import { SezioneTfr } from "./carriera/SezioneTfr";
import { SezioneContratti } from "./carriera/SezioneContratti";
import { BustaModal } from "./carriera/BustaModal";
import { GeneraAnnoModal } from "./carriera/GeneraAnnoModal";
import { TfrModal } from "./carriera/TfrModal";
import { JobModal } from "./carriera/JobModal";

export function CarrieraPage({ data, update, notify, setConfirmDlg, setTxModal }) {
  const [tab, setTab] = useState("stipendio");
  const [anno, setAnno] = useState(new Date().getFullYear());
  const [bustaEdit, setBustaEdit] = useState(null);
  const [jobEdit, setJobEdit] = useState(null);
  const [tfrEdit, setTfrEdit] = useState(null);
  const [genOpen, setGenOpen] = useState(false);
  const st = useCarrieraStats(data, anno);
  const jobAttivo = contrattoInCorso(st.jobs, todayISO()) || st.jobs[0];

  const salvaBusta = (b) => {
    const nomeMese = labelMk(b.mese).toLowerCase();
    if ((data.payslips || []).some((p) => p.mese === b.mese && p.id !== b.id)) {
      notify(`C'è già una busta di ${nomeMese}: modifica quella`, { error: true });
      return;
    }
    update((d) => {
      if (!d.payslips) d.payslips = [];
      const i = d.payslips.findIndex((x) => x.id === b.id);
      if (i >= 0) d.payslips[i] = b;
      else d.payslips.push({ ...b, id: b.id || uid() });
      d.payslips.sort((a, x) => a.mese.localeCompare(x.mese));
      return d;
    });
    setBustaEdit(null);
    // le buste non toccano i saldi: l'entrata sul conto si registra a parte, già compilata
    const importo = cents(nettoTotale(b));
    notify(`Busta paga di ${nomeMese} salvata`, importo > 0 && {
      action: { label: "Registra l'entrata", run: () => setTxModal({ tipo: "entrata", importo, note: `Stipendio ${nomeMese}` }) },
    });
  };

  const eliminaBusta = (b) =>
    setConfirmDlg({
      title: "Eliminare la busta paga?",
      msg: `La busta di ${labelMk(b.mese).toLowerCase()} viene eliminata.`,
      onOk: () => {
        update((d) => {
          d.payslips = d.payslips.filter((x) => x.id !== b.id);
          return d;
        });
        setBustaEdit(null);
        notify("Busta paga eliminata");
      },
    });

  const generaAnno = ({ jobId, ral, mensilita, netto, sovrascrivi }) => {
    const mesi = mesiDaGenerare(st.jobById[jobId], anno, todayISO());
    if (!mesi.length) {
      notify(`Nel ${anno} non ci sono mesi da generare: il contratto non era attivo o i mesi devono ancora arrivare`, { error: true });
      return;
    }
    const prima = data.payslips || [];
    update((d) => {
      if (!d.payslips) d.payslips = [];
      const lordoMese = ral / mensilita;
      for (const mk of mesi) {
        const esistente = d.payslips.find((p) => p.mese === mk);
        if (esistente && !sovrascrivi) continue;
        const rec = {
          id: esistente?.id || uid(),
          jobId,
          mese: mk,
          auto: true,
          ral,
          lordo: Math.round(lordoMese * 100) / 100,
          netto: cents(netto),
          tfr: 0,
          bonus: 0,
          straordinari: 0,
          rimborsi: 0,
          tredicesima:
            mensilita >= 13 && mk.endsWith("-12") ? Math.round(netto * 100) / 100 : 0,
          quattordicesima:
            mensilita >= 14 && mk.endsWith("-06") ? Math.round(netto * 100) / 100 : 0,
          trattenute: cents(cents(lordoMese) - netto),
          note: "Generata automaticamente",
        };
        if (esistente) Object.assign(esistente, rec);
        else d.payslips.push(rec);
      }
      d.payslips.sort((a, x) => a.mese.localeCompare(x.mese));
      return d;
    });
    setGenOpen(false);
    notify(`Mesi del ${anno} generati: puoi modificarli uno per uno`, {
      undo: () => {
        update((d) => { d.payslips = structuredClone(prima); return d; });
        notify("Mesi generati tolti");
      },
    });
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

  const eliminaJob = (j) => {
    update((d) => { d.jobs = d.jobs.filter((x) => x.id !== j.id); return d; });
    setJobEdit(null);
    notify("Contratto eliminato, le buste paga restano", {
      undo: () => {
        update((d) => { d.jobs.push(j); return d; });
        notify("Contratto ripristinato");
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Lavoro"
        tabs={<Segmented label="Sezione" value={tab} onChange={setTab} options={[{ value: "stipendio", label: "Stipendio" }, { value: "tfr", label: "TFR" }, { value: "contratti", label: "Contratti" }]} />}
        secondary={tab !== "contratti" && <PeriodStepper label={anno} onPrev={() => setAnno((y) => y - 1)} onNext={() => setAnno((y) => y + 1)} />}
      />
      <p className="mb-4 text-sm text-muted">Buste paga e TFR non toccano i saldi dei conti. Il TFR può essere incluso nel Patrimonio dal Riepilogo.</p>

      {tab === "stipendio" && !st.jobs.length && !st.payslips.length && (
        <Card className="p-4 sm:p-6 text-center">
          <EmptyState text="Aggiungi il tuo contratto: da lì compili le buste paga, anche un anno intero in una volta." />
          <BtnPrimary onClick={() => { setTab("contratti"); setJobEdit({}); }}>Aggiungi il contratto</BtnPrimary>
        </Card>
      )}
      {tab === "stipendio" && (st.jobs.length > 0 || st.payslips.length > 0) && (
        <SezioneStipendio
          {...{
            st,
            anno,
            setBustaEdit,
            setGenOpen,
          }}
        />
      )}
      {tab === "tfr" && <SezioneTfr {...{ st, anno, setTfrEdit }} />}
      {tab === "contratti" && (
        <SezioneContratti
          {...{ st, setJobEdit }}
        />
      )}

      {/* montati solo da aperti: i campi non si azzerano se i dati cambiano mentre si scrive */}
      {bustaEdit && (
        <BustaModal
          busta={bustaEdit}
          jobs={st.jobs}
          anno={anno}
          onClose={() => setBustaEdit(null)}
          onSave={salvaBusta}
          onDelete={eliminaBusta}
        />
      )}
      {genOpen && (
        <GeneraAnnoModal
          anno={anno}
          jobs={st.jobs}
          jobAttivo={jobAttivo}
          onClose={() => setGenOpen(false)}
          onGenera={generaAnno}
        />
      )}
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
        onDelete={eliminaJob}
      />
    </div>
  );
}
