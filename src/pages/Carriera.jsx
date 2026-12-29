import { useState } from "react";
import { labelMk, mkOf, todayISO, uid } from "../utils/helpers";
import { cents } from "../utils/finance";
import { cedoliniStore } from "../services/cedoliniStore";
import { contrattoInCorso, useCarrieraStats } from "../hooks/useCarriera";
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

export function CarrieraPage({ data, update, notify, setConfirmDlg }) {
  const [tab, setTab] = useState("stipendio");
  const [anno, setAnno] = useState(new Date().getFullYear());
  const [bustaEdit, setBustaEdit] = useState(null);
  const [jobEdit, setJobEdit] = useState(null);
  const [tfrEdit, setTfrEdit] = useState(null);
  const [genOpen, setGenOpen] = useState(false);
  const st = useCarrieraStats(data, anno);
  const jobAttivo = contrattoInCorso(st.jobs, todayISO()) || st.jobs[0];

  const salvaBusta = async (b, allegato) => {
    const nomeMese = labelMk(b.mese).toLowerCase();
    if ((data.payslips || []).some((p) => p.mese === b.mese && p.id !== b.id)) {
      notify(`C'è già una busta di ${nomeMese}: modifica quella`, { error: true });
      return;
    }
    const prima = (data.payslips || []).find((p) => p.id === b.id);
    try {
      if (allegato && b.cedolino?.tipo === "file") await cedoliniStore.salva(b.id, allegato);
      else if (prima?.cedolino?.tipo === "file" && b.cedolino?.tipo !== "file") await cedoliniStore.elimina(b.id);
    } catch {
      notify("Allegato non salvato: spazio esaurito o archivio non disponibile", { error: true });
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
    notify(`Busta paga di ${nomeMese} salvata`);
  };

  const eliminaBusta = (b) =>
    setConfirmDlg({
      title: "Eliminare la busta paga?",
      msg: `La busta di ${labelMk(b.mese).toLowerCase()} e il suo allegato vengono eliminati.`,
      onOk: () => {
        cedoliniStore.elimina(b.id);
        update((d) => {
          d.payslips = d.payslips.filter((x) => x.id !== b.id);
          return d;
        });
        setBustaEdit(null);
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
        const rec = {
          id: esistente?.id || uid(),
          jobId,
          mese: mk,
          auto: true,
          ral,
          lordo: Math.round(lordoMese * 100) / 100,
          netto: cents(netto),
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
        onDelete={eliminaBusta}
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
