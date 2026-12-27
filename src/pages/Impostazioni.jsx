import { useRef } from "react";
import { eur } from "../utils/helpers";
import { purgeableIds, withoutPurged } from "../utils/finance";
import { hasLogoDevKey } from "../utils/logoDev";
import { Card } from "../components/ui/Card";
import { BtnGhost, BtnDanger } from "../components/ui/Buttons";
import { PageHeader } from "../components/ui/PageHeader";
import { freshData } from "../config/constants";
import { PreferenzeSettings } from "./impostazioni/PreferenzeSettings";
import { AccountSettings } from "./impostazioni/AccountSettings";
import { MailSettings } from "./impostazioni/MailSettings";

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
  const configuredServices = [
    user,
    hasLogoDevKey(),
  ].filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Impostazioni" />

      <nav
        aria-label="Indice delle impostazioni"
        className="sticky -top-4 z-20 mb-7 grid grid-cols-2 gap-2 rounded-2xl border border-line bg-card p-2 sm:grid-cols-4 md:-top-6"
      >
        <SettingsJump href="#settings-preferences" title="Preferenze" summary={`${data.settings?.theme === "light" ? "Chiaro" : "Scuro"}, ${data.settings?.currency || "EUR"}`} />
        <SettingsJump href="#settings-services" title="Collegamenti" summary={`${configuredServices}/2 configurati`} />
        <SettingsJump href="#settings-data" title="Dati e backup" summary={`${backups.length} backup`} />
        <SettingsJump href="#settings-maintenance" title="Manutenzione" summary={`${trash.length} nel cestino`} />
      </nav>

      <SettingsSection
        id="settings-preferences"
        title="Preferenze"
        description="Aspetto e modalità di visualizzazione."
      >
        <PreferenzeSettings data={data} update={update} notify={notify} />
      </SettingsSection>

      <SettingsSection
        id="settings-services"
        title="Collegamenti e servizi"
        description="Configura account, accesso Google e invio email."
      >
        {user ? (
          <AccountSettings user={user} onSignOut={onSignOut} signOutError={signOutError}>
            <MailSettings user={user} connectionError={mailConnectionError} settingsRevision={mailSettingsRevision} />
          </AccountSettings>
        ) : (
          <p className="text-sm text-muted">Modalità locale: i dati restano in questo browser.</p>
        )}
      </SettingsSection>

      <SettingsSection
        id="settings-data"
        title="Dati e backup"
        description="Esporta i tuoi dati, importa un archivio o ripristina una copia."
      >
        <Card className="mb-4 p-4 sm:p-5">
          <h3 className="font-display text-lg text-ink mb-1">Esporta e importa</h3>
          <p className="mb-4 text-sm text-muted">
            Tutti i tuoi dati, sempre tuoi. Il salvataggio è comunque automatico e
            persistente.
          </p>
          <div className="flex flex-wrap gap-3">
            <BtnGhost onClick={exportCSV}>CSV</BtnGhost>
            <BtnGhost onClick={exportJSON}>Backup JSON</BtnGhost>
            <BtnGhost onClick={() => fileRef.current?.click()}>
              Importa JSON
            </BtnGhost>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={importJSON}
            />
          </div>
        </Card>

        <Card className="mb-4 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display text-lg text-ink">Backup automatici</h3>
              <p className="mt-0.5 text-sm text-muted">
                Creati periodicamente durante l'uso. Ripristino con un clic.
              </p>
            </div>
            <BtnGhost onClick={manualBackup} className="shrink-0 whitespace-nowrap">Crea ora</BtnGhost>
          </div>
          <div className="space-y-2">
            {backups.map((b) => (
              <div
                key={b.slot}
                className="flex items-center justify-between p-3 rounded-[10px] bg-raised border border-line"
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
              <p className="text-xs text-muted">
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
        <Card className="mb-4 p-4 sm:p-5">
          <h3 className="font-display text-lg text-ink mb-1">Cestino</h3>
          <p className="mb-3 text-sm text-muted">
            I movimenti eliminati restano qui finché non decidi tu.
          </p>
          <div className="space-y-2">
            {trash.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-[10px] bg-raised border border-line"
              >
                <div className="min-w-0">
                  <p className="text-sm text-ink truncate">
                    {t.note || catById[t.categoria]?.nome} ({eur(t.importo)})
                  </p>
                  <p className="text-xs text-muted">
                    Eliminato il{" "}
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
              <p className="text-xs text-muted">Il cestino è vuoto.</p>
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
          <h3 className="font-display text-lg text-ink mb-1">Azzera tutto</h3>
          <p className="mb-3 text-sm text-muted">
            Azioni irreversibili, con doppia conferma.
          </p>
          <BtnDanger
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
          >
            Azzera tutti i dati
          </BtnDanger>
        </Card>
      </SettingsSection>
    </div>
  );
}

function SettingsJump({ href, title, summary }) {
  return (
    <a
      href={href}
      className="rounded-full border border-line px-3 py-2 transition-colors hover:bg-field-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="block text-sm font-medium text-ink">{title}</span>
      <span className="mt-0.5 block text-xs text-muted">{summary}</span>
    </a>
  );
}

function SettingsSection({ id, title, description, children }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mb-8 last:mb-0 scroll-mt-28"
    >
      <div className="mb-3">
        <h2 id={`${id}-title`} className="font-display text-2xl text-ink">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}
