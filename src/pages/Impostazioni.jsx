import { useMemo, useRef, useState } from "react";
import { eur } from "../utils/helpers";
import { purgeableIds, withoutPurged } from "../utils/finance";
import { hasLogoDevKey } from "../utils/logoDev";
import { Card } from "../components/ui/Card";
import { BtnGhost, BtnDanger } from "../components/ui/Buttons";
import { PageHeader } from "../components/ui/PageHeader";
import { freshData } from "../config/constants";
import { PreferenzeSettings } from "./impostazioni/PreferenzeSettings";
import { AccountSettings } from "./impostazioni/AccountSettings";
import { ImportaMovimenti } from "./impostazioni/ImportaMovimenti";
import { CompletaLoghi } from "./impostazioni/CompletaLoghi";
import { logoProposals } from "../utils/companies";

export function Impostazioni({
  data,
  update,
  backups,
  manualBackup,
  restoreBackup,
  exportJSON,
  exportCSV,
  importJSON,
  restoreTx,
  hardDelete,
  catById,
  notify,
  setConfirmDlg,
  setData,
  user,
  mailConnectionError,
  mailSettingsRevision,
  onSignOut,
  signOutError,
}) {
  const trash = data.transactions.filter((t) => t.deletedAt);
  const purgeable = purgeableIds(trash, data.credits);
  const emptyTrash = () => setConfirmDlg({
    msg: `Eliminare definitivamente ${purgeable.size} ${purgeable.size === 1 ? "movimento" : "movimenti"} del cestino? Questa azione non è reversibile.`,
    onOk: () => {
      setData((d) => ({ ...d, transactions: withoutPurged(d.transactions, purgeable) }));
      notify("Cestino svuotato");
    },
  });
  const fileRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [completing, setCompleting] = useState(false);
  const proposte = useMemo(() => (hasLogoDevKey() ? logoProposals(data.transactions) : []), [data.transactions]);
  const senzaLogo = proposte.reduce((s, p) => s + p.ids.length, 0);

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Impostazioni" />

      <SettingsSection
        id="settings-preferences"
        title="Preferenze"
        description="Aspetto e modalità di visualizzazione."
      >
        <PreferenzeSettings data={data} update={update} notify={notify} />
      </SettingsSection>

      <SettingsSection
        id="settings-services"
        title="Account"
        description="Come accedi e da dove partono i promemoria."
      >
        {user ? (
          <AccountSettings user={user} onSignOut={onSignOut} signOutError={signOutError} connectionError={mailConnectionError} settingsRevision={mailSettingsRevision} />
        ) : (
          <Card className="p-4 text-sm text-muted sm:p-5">Modalità locale: i dati restano in questo browser.</Card>
        )}
      </SettingsSection>

      <SettingsSection
        id="settings-data"
        title="Dati e backup"
        description="Esporta i tuoi dati, importa un archivio o ripristina una copia."
      >
        <Card className="p-4 sm:p-5">
          <div className="divide-y divide-line">
            <DataAction
              title="Esporta i movimenti"
              description="Un file CSV con tutti i movimenti, da aprire in Excel o Google Fogli. Non contiene il cestino né gli altri dati."
              action="Esporta CSV"
              onClick={exportCSV}
            />
            <DataAction
              title="Importa i movimenti"
              description="Porta nell’app i movimenti di un foglio Excel o Google. Si aggiungono a quelli che hai già: scegli tu come abbinare categorie, conti e metodi."
              action="Importa CSV"
              onClick={() => setImporting(true)}
            />
            <DataAction
              title="Salva una copia completa"
              description="Un file JSON con tutti i dati dell’app, da conservare o portare altrove. Gli allegati delle buste paga non sono inclusi."
              action="Esporta JSON"
              onClick={exportJSON}
            />
            <DataAction
              title="Ripristina una copia completa"
              description="Carica un file JSON salvato da qui. Sostituisce tutti i dati attuali; prima viene creato un backup."
              action="Importa JSON"
              onClick={() => fileRef.current?.click()}
            />
            {hasLogoDevKey() && (
              <DataAction
                title="Completa i loghi"
                description={`L’app cerca il nome dell’azienda nella descrizione dei movimenti senza logo; vedi la proposta e confermi tu. ${senzaLogo ? `Oggi: ${senzaLogo} ${senzaLogo === 1 ? "movimento" : "movimenti"}.` : "Oggi non ce ne sono."}`}
                action="Completa i loghi"
                onClick={() => setCompleting(true)}
                disabled={!senzaLogo}
              />
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={importJSON}
          />
          <ImportaMovimenti
            open={importing}
            onClose={() => setImporting(false)}
            data={data}
            update={update}
            manualBackup={manualBackup}
            notify={notify}
            onImported={(nuovi) => setCompleting(hasLogoDevKey() && logoProposals([...nuovi, ...data.transactions]).length > 0)}
          />
          {completing && proposte.length > 0 && (
            <CompletaLoghi proposte={proposte} onClose={() => setCompleting(false)} update={update} manualBackup={manualBackup} notify={notify} />
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <DataAction
            title="Backup automatici"
            description="Creati periodicamente durante l’uso: si ripristinano con un clic."
            action="Crea ora"
            onClick={manualBackup}
          />
          <div className="mt-3 space-y-2">
            {backups.map((b) => (
              <div
                key={b.slot}
                className="flex items-center justify-between gap-3 p-3 rounded-[10px] bg-raised border border-line"
              >
                <div>
                  <p className="text-sm text-ink">
                    {new Date(b.ts).toLocaleString("it-IT")}
                  </p>
                  <p className="text-xs text-muted">{b.n} movimenti</p>
                </div>
                <BtnGhost
                  onClick={() => restoreBackup(b.slot)}
                >
                  Ripristina
                </BtnGhost>
              </div>
            ))}
            {backups.length === 0 && (
              <p className="text-sm text-muted">
                Nessun backup ancora: verranno creati automaticamente mentre usi
                l'app.
              </p>
            )}
          </div>
        </Card>
      </SettingsSection>

      <SettingsSection
        id="settings-maintenance"
        title="Manutenzione"
        description="Recupera o elimina definitivamente i dati."
      >
        <Card className="p-4 sm:p-5">
          <h3 className="text-[15px] font-semibold text-ink">Cestino</h3>
          <p className="mt-0.5 mb-3 text-sm text-muted">
            I movimenti eliminati restano qui finché non decidi tu.
          </p>
          <div className="space-y-2">
            {trash.map((t) => (
              <div
                key={t.id}
                className="flex flex-col gap-2 p-3 rounded-[10px] bg-raised border border-line sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-ink truncate">
                    {t.note || catById[t.categoria]?.nome}
                  </p>
                  <p className="text-xs text-muted">
                    {eur(t.importo)}, eliminato il{" "}
                    {new Date(t.deletedAt).toLocaleDateString("it-IT")}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <BtnGhost
                    onClick={() => restoreTx(t.id)}
                  >
                    Ripristina
                  </BtnGhost>
                  <button
                    onClick={() => hardDelete(t.id)}
                    className="min-h-11 px-2 text-sm text-down hover:underline"
                  >
                    Elimina
                  </button>
                </div>
              </div>
            ))}
            {trash.length === 0 && (
              <p className="text-sm text-muted">Il cestino è vuoto.</p>
            )}
          </div>
          {trash.length > purgeable.size && (
            <p className="text-xs text-muted mt-3">
              I movimenti collegati a un credito aperto restano nel cestino anche svuotandolo.
            </p>
          )}
          {purgeable.size > 0 && (
            <BtnGhost onClick={emptyTrash} className="mt-3">
              Svuota cestino
            </BtnGhost>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <DataAction
            title="Azzera tutti i dati"
            description="Cancella tutto e riparte da zero. Chiede due conferme e prima crea un backup."
            action="Azzera tutto"
            Button={BtnDanger}
            onClick={() =>
              setConfirmDlg({
                msg: "Azzerare TUTTI i dati e ripartire da zero? Viene creato un backup automatico prima dell'azzeramento.",
                onOk: () => setConfirmDlg({
                  msg: "Ultima conferma: movimenti, conti e tutto il resto verranno cancellati, anche dall'account.",
                  onOk: async () => {
                    // senza backup non si cancella nulla
                    if (!(await manualBackup())) return;
                    setData(freshData());
                    notify("Dati azzerati (backup disponibile)");
                  },
                }),
              })
            }
          />
        </Card>
      </SettingsSection>
    </div>
  );
}

function DataAction({ title, description, action, onClick, disabled, Button = BtnGhost }) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
      <Button onClick={onClick} disabled={disabled} className="shrink-0 whitespace-nowrap self-start sm:self-center">{action}</Button>
    </div>
  );
}

// sugli schermi larghi il titolo della sezione sta a sinistra, così le righe non si allargano troppo
function SettingsSection({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="mb-8 last:mb-0 xl:grid xl:grid-cols-[15rem_minmax(0,48rem)] xl:gap-8">
      <div className="mb-3">
        <h2 id={id} className="font-display text-xl text-ink">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
      <div className="min-w-0 max-w-3xl space-y-4">{children}</div>
    </section>
  );
}
