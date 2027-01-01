import { Plus } from "lucide-react";
import { eur, fmtDate, quanti, todayISO } from "../../utils/helpers";
import { contrattoInCorso } from "../../utils/contratti";
import { nelFondo } from "../../utils/tfr";
import { Card } from "../../components/ui/Card";
import { BtnModifica, BtnPrimary } from "../../components/ui/Buttons";
import { Chip, EmptyState } from "../../components/ui/Typography";

const periodo = (j) => [j.assunzione && `dal ${fmtDate(j.assunzione)}`, j.fine && `al ${fmtDate(j.fine)}`].filter(Boolean).join(" ") || "—";

export function SezioneContratti({ st, setJobEdit }) {
  const oggi = todayISO();
  const inCorsoId = contrattoInCorso(st.jobs, oggi)?.id;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{quanti(st.jobs.length, "contratto registrato", "contratti registrati")}</p>
        <BtnPrimary onClick={() => setJobEdit({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo contratto</BtnPrimary>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {st.jobs.map((j) => (
          <Card key={j.id} className="p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 basis-36 flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="min-w-0 break-words font-display text-lg text-ink">{j.azienda}</h2>
                {j.id === inCorsoId && <Chip tone="up">in corso</Chip>}
                {j.fine && j.fine < oggi && <Chip>concluso</Chip>}
              </div>
              <BtnModifica nome={`il contratto con ${j.azienda}`} onClick={() => setJobEdit(j)} className="-my-2 -mr-3 ml-auto" />
            </div>
            <p className="mt-1 break-words text-sm text-muted">{[j.ruolo, j.livello && `livello ${j.livello}`, j.ccnl].filter(Boolean).join(", ")}</p>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              {[
                ["RAL", eur(j.ral)],
                ["Mensilità", j.mensilita],
                ["Periodo", periodo(j)],
                ["TFR", nelFondo(j, "9999-12") ? `al fondo pensione dal ${fmtDate(j.fondoDal)}` : "in azienda"],
              ].map(([nome, valore]) => (
                <div key={nome} className="min-w-0">
                  <dt className="text-muted">{nome}</dt>
                  <dd className="mt-1 break-words tabular-nums text-ink">{valore}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
        {!st.jobs.length && (
          <Card className="p-6 sm:col-span-2">
            <EmptyState text="Nessun contratto. Aggiungine uno: le buste paga si compilano da lì." />
          </Card>
        )}
      </div>
    </div>
  );
}
