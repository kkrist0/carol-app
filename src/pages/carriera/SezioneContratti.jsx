import { Plus } from "lucide-react";
import { eur, fmtDate, todayISO } from "../../utils/helpers";
import { contrattoInCorso } from "../../hooks/useCarriera";
import { Card } from "../../components/ui/Card";
import { BtnPrimary } from "../../components/ui/Buttons";
import { Chip, EmptyState } from "../../components/ui/Typography";

export function SezioneContratti({ st, setJobEdit, setConfirmDlg, update, notify }) {
  const inCorsoId = contrattoInCorso(st.jobs, todayISO())?.id;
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
                <h2 className="truncate text-body font-semibold text-ink">{j.azienda}</h2>
                <p className="text-xs text-muted truncate">
                  {j.ruolo}
                  {j.livello ? `, ${j.livello}` : ""}
                  {j.ccnl ? `, ${j.ccnl}` : ""}
                </p>
              </div>
              {j.id === inCorsoId && <Chip tone="up">in corso</Chip>}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-4 text-xs">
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
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setJobEdit(j)}
                className="min-h-11 pr-2 text-sm text-muted hover:text-ink"
              >
                Modifica
              </button>
              <button
                onClick={() =>
                  setConfirmDlg({
                    title: "Eliminare il contratto?",
                    msg: `Il contratto con ${j.azienda} viene eliminato. Le buste paga restano.`,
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
