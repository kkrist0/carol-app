import { useState, useEffect, useRef } from "react";
import { ChevronDown, Moon, Sun } from "lucide-react";
import { eur } from "../utils/helpers";
import { hasLogoDevKey } from "../utils/logoDev";
import { Card } from "../components/Card";
import { BtnPrimary, BtnGhost } from "../components/Buttons";
import { Input, Select, Label } from "../components/Forms";
import { freshData, SUPPORTED_CURRENCIES } from "../config/constants";
import { Spinner } from "../components/Spinner";
import { GoogleMark } from "../components/GoogleMark";
import { supabaseConfigured } from "../services/supabase";
import { mailService } from "../services/mail";
import { beginGoogleMailConnection } from "../services/googleMailAuth";

export function Impostazioni({
  data,
  update,
  backups,
  manualBackup,
  restoreBackup,
  exportJSON,
  exportCSV,
  exportXLSX,
  importJSON,
  restoreTx,
  hardDelete,
  catById,
  notify,
  setConfirmDlg,
  setData,
  syncCfg,
  saveSyncCfg,
  syncState,
  pushNow,
  pullNow,
  pendingPush,
  user,
  mailConnectionError,
  mailSettingsRevision,
  onSignOut,
  signOutError,
}) {
  const trash = data.transactions.filter((t) => t.deletedAt);
  const fileRef = useRef(null);
  const configuredServices = [
    user || syncCfg.enabled,
    hasLogoDevKey(),
  ].filter(Boolean).length;

  return (
    <div className="w-full max-w-[2400px] mx-auto">
      <header className="mb-5" style={{ animation: "fadeUp .5s both" }}>
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
          Impostazioni
        </p>
        <h1 className="font-display text-xl sm:text-2xl text-white mt-1">
          Dati, backup e sicurezza
        </h1>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl">
          Gestisci preferenze, collegamenti e copie dei tuoi dati. Le sezioni
          sono tutte visibili e raggiungibili dall'indice.
        </p>
      </header>

      <nav
        aria-label="Indice delle impostazioni"
        className="glass-strong sticky top-2 z-20 mb-7 grid grid-cols-2 gap-2 rounded-2xl p-2 shadow-xl sm:grid-cols-4"
      >
        <SettingsJump href="#settings-preferences" title="Preferenze" summary={`${data.settings?.theme === "light" ? "Chiaro" : "Scuro"} · ${data.settings?.currency || "EUR"}`} />
        <SettingsJump href="#settings-services" title="Collegamenti" summary={`${configuredServices}/2 configurati`} />
        <SettingsJump href="#settings-data" title="Dati e backup" summary={`${backups.length} backup`} />
        <SettingsJump href="#settings-maintenance" title="Manutenzione" summary={`${trash.length} nel cestino`} />
      </nav>

      <SettingsSection
        id="settings-preferences"
        title="Preferenze"
        description="Aspetto e modalità di visualizzazione."
        summary={`${data.settings?.theme === "light" ? "Tema chiaro" : "Tema scuro"} · ${data.settings?.currency || "EUR"}`}
      >
        <PreferenzeSettings data={data} update={update} notify={notify} />
      </SettingsSection>

      <SettingsSection
        id="settings-services"
        title="Collegamenti e servizi"
        description="Configura account, accesso Google e invio email."
        summary={`${configuredServices} di 2 configurati`}
      >
        {user ? (
          <AccountSettings user={user} onSignOut={onSignOut} signOutError={signOutError}>
            <MailSettings user={user} connectionError={mailConnectionError} settingsRevision={mailSettingsRevision} />
          </AccountSettings>
        ) : (
          <SyncSettings data={data} syncCfg={syncCfg} saveSyncCfg={saveSyncCfg} syncState={syncState} pushNow={pushNow} pullNow={pullNow} pendingPush={pendingPush} />
        )}
      </SettingsSection>

      <SettingsSection
        id="settings-data"
        title="Dati e backup"
        description="Esporta i tuoi dati, importa un archivio o ripristina una copia."
        summary={`${backups.length} backup`}
      >
        <Card className="p-5 mb-4" hover={false} delay={60}>
          <h2 className="font-display text-white mb-1">Esporta e importa</h2>
          <p className="text-xs text-slate-500 mb-4">
            Tutti i tuoi dati, sempre tuoi. Il salvataggio è comunque automatico e
            persistente.
          </p>
          <div className="flex flex-wrap gap-3">
            <BtnPrimary onClick={exportXLSX}>Excel (.xlsx)</BtnPrimary>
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

        <Card className="p-5 mb-4" hover={false} delay={120}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-white">Backup automatici</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Creati periodicamente durante l'uso. Ripristino con un clic.
              </p>
            </div>
            <BtnGhost onClick={manualBackup}>Crea ora</BtnGhost>
          </div>
          <div className="space-y-2">
            {backups.map((b) => (
              <div
                key={b.slot}
                className="flex items-center justify-between p-3 rounded-xl bg-white/4 border border-white/6"
              >
                <div>
                  <p className="text-sm text-white">
                    {new Date(b.ts).toLocaleString("it-IT")}
                  </p>
                  <p className="text-xs text-slate-500">{b.n} movimenti</p>
                </div>
                <BtnGhost
                  onClick={() => restoreBackup(b.slot)}
                  className="py-1.5! text-xs!"
                >
                  Ripristina
                </BtnGhost>
              </div>
            ))}
            {backups.length === 0 && (
              <p className="text-xs text-slate-500">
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
        summary={`${trash.length} ${trash.length === 1 ? "movimento" : "movimenti"} nel cestino`}
      >
        <Card className="p-5 mb-4" hover={false} delay={180}>
          <h2 className="font-display text-white mb-1">Cestino</h2>
          <p className="text-xs text-slate-500 mb-3">
            I movimenti eliminati restano qui finché non decidi tu.
          </p>
          <div className="space-y-2">
            {trash.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-xl bg-white/4 border border-white/6"
              >
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">
                    {t.note || catById[t.categoria]?.nome} · {eur(t.importo)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Eliminato il{" "}
                    {new Date(t.deletedAt).toLocaleDateString("it-IT")}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <BtnGhost
                    onClick={() => restoreTx(t.id)}
                    className="py-1.5! text-xs!"
                  >
                    Ripristina
                  </BtnGhost>
                  <button
                    onClick={() => hardDelete(t.id)}
                    className="text-xs text-rose-300/80 hover:text-rose-300 px-2 transition-colors"
                  >
                    Elimina
                  </button>
                </div>
              </div>
            ))}
            {trash.length === 0 && (
              <p className="text-xs text-slate-500">Il cestino è vuoto.</p>
            )}
          </div>
        </Card>

        <Card className="p-5" hover={false} delay={240}>
          <h2 className="font-display text-white mb-1">Zona rossa</h2>
          <p className="text-xs text-slate-500 mb-3">
            Azioni irreversibili, con doppia conferma.
          </p>
          <BtnGhost
            onClick={() =>
              setConfirmDlg({
                msg: "Azzerare TUTTI i dati e ripartire da zero? Viene creato un backup automatico prima dell'azzeramento.",
                onOk: async () => {
                  await manualBackup();
                  setData(freshData(false));
                  notify("Dati azzerati (backup disponibile)");
                },
              })
            }
            className="text-rose-300! hover:bg-rose-500/10!"
          >
            Azzera tutti i dati
          </BtnGhost>
        </Card>
      </SettingsSection>
    </div>
  );
}

function SettingsJump({ href, title, summary }) {
  return (
    <a
      href={href}
      className="rounded-xl border border-white/5 px-3 py-2 transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
    >
      <span className="block text-sm font-medium text-white">{title}</span>
      <span className="mt-0.5 block text-xs text-slate-400">{summary}</span>
    </a>
  );
}

function SettingsSection({ id, title, description, summary, children }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mb-8 scroll-mt-28"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id={`${id}-title`}
            className="font-display text-lg font-semibold text-white"
          >
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">{description}</p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">
          {summary}
        </span>
      </div>
      {children}
    </section>
  );
}

export function PreferenzeSettings({ data, update, notify }) {
  const currentTheme = data?.settings?.theme || "dark";
  const currentCurrency = data?.settings?.currency || "EUR";

  return (
    <Card className="p-5 mb-4" hover={false} delay={45}>
      <h2 className="font-display text-white mb-1">Preferenze</h2>
      <p className="text-xs text-slate-500 mb-4">
        Personalizza l'aspetto visivo e la valuta di visualizzazione dell'applicazione.
      </p>

      <div className="space-y-4 pt-1">
        {/* --- SELETTORE TEMA --- */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-white/5">
          <div>
            <span className="text-sm font-medium text-white block">
              Tema dell'interfaccia
            </span>
            <span className="text-xs text-slate-400">
              Scegli tra la modalità scura (consigliata) o chiara.
            </span>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-white/5 border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => {
                update((d) => {
                  if (!d.settings) d.settings = {};
                  d.settings.theme = "dark";
                  return d;
                });
                notify("Tema Scuro attivato");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                currentTheme === "dark"
                  ? "bg-indigo-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              Scuro
            </button>

            <button
              type="button"
              onClick={() => {
                update((d) => {
                  if (!d.settings) d.settings = {};
                  d.settings.theme = "light";
                  return d;
                });
                notify("Tema Chiaro attivato");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                currentTheme === "light"
                  ? "bg-indigo-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              Chiaro
            </button>
          </div>
        </div>

        {/* --- SELETTORE VALUTA --- */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2">
          <div>
            <span className="text-sm font-medium text-white block">
              Valuta di visualizzazione
            </span>
            <span className="text-xs text-slate-400">
              I dati restano salvati in Euro. Scegli la valuta di conversione a schermo.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white/5 border border-white/10 rounded-xl">
            {SUPPORTED_CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => {
                  update((d) => {
                    if (!d.settings) d.settings = {};
                    d.settings.currency = c.code;
                    return d;
                  });
                  notify(`Valuta impostata su ${c.name} (${c.symbol})`);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  currentCurrency === c.code
                    ? "bg-indigo-600 text-white shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {c.code} ({c.symbol})
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function AccountSettings({ user, onSignOut, signOutError, children }) {
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [linkError, setLinkError] = useState("");
  const googleLinked = user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google") ||
    user?.identities?.some((identity) => identity.provider === "google");
  const loginProvider = user?.app_metadata?.provider === "google"
    ? "Google"
    : "email e password";

  const linkGoogle = async () => {
    setLinkingGoogle(true);
    setLinkError("");
    try {
      await beginGoogleMailConnection(user);
    } catch (error) {
      setLinkError(error.message || "Collegamento Google non riuscito.");
      setLinkingGoogle(false);
    }
  };

  return (
    <Card className="p-5 mb-4" hover={false}>
      <h2 className="font-display text-white mb-1">Account e sincronizzazione</h2>
      <p className="text-xs text-slate-400 mb-4">
        Accesso con <b className="text-slate-200">{loginProvider}</b> · {user.email}. I tuoi dati vengono salvati nel tuo spazio privato Supabase.
      </p>
      {signOutError && <p role="alert" className="mb-3 text-xs text-rose-300">{signOutError}</p>}
      {googleLinked ? (
        <p role="status" className="mb-3 flex items-center gap-2 text-xs text-emerald-200">
          <GoogleMark className="h-4 w-4" />
          Account Google collegato per l’accesso.
        </p>
      ) : (
        <div className="mb-3">
          <p className="mb-2 text-xs text-slate-400">
            Collega l’account Google che vuoi usare per accedere e inviare i promemoria da Gmail. Può avere un’email diversa da quella C.A.R.O.L.; il tuo account principale non cambia. Google richiederà il consenso `gmail.send`.
          </p>
          <BtnGhost onClick={linkGoogle} disabled={linkingGoogle}>
            {linkingGoogle
              ? <span className="flex items-center gap-2"><Spinner />Collego Google…</span>
              : <span className="flex items-center gap-2"><GoogleMark className="h-4 w-4" />Collega account Google</span>}
          </BtnGhost>
          {linkError && <p role="alert" className="mt-2 text-xs text-rose-300">{linkError}</p>}
        </div>
      )}
      <div className="mt-4 border-t border-white/5 pt-4">
        {children}
      </div>
      <BtnGhost onClick={onSignOut}>Esci dall’account</BtnGhost>
    </Card>
  );
}

function MailSettings({ user, connectionError, settingsRevision = 0 }) {
  const [status, setStatus] = useState(null);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [loadedRevision, setLoadedRevision] = useState(-1);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);
  const [tested, setTested] = useState(false);
  const [smtpExpanded, setSmtpExpanded] = useState(false);
  const [smtp, setSmtp] = useState(() => ({
    host: "",
    port: "465",
    secure: true,
    username: "",
    password: "",
    fromName: user?.user_metadata?.full_name || user?.user_metadata?.name || "",
    fromEmail: user?.email || "",
  }));
  const loading = Boolean(user && supabaseConfigured && (loadedUserId !== user.id || loadedRevision !== settingsRevision));
  const userId = user?.id;
  const userEmail = user?.email;
  const googleIdentity = user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google") ||
    user?.identities?.some((identity) => identity.provider === "google");

  useEffect(() => {
    let active = true;
    if (!userId || !supabaseConfigured) return () => { active = false; };
    mailService.getSettings()
      .then((result) => {
        if (!active) return;
        setStatus(result);
        if (result.smtp?.configured) {
          setSmtp((current) => ({
            ...current,
            host: result.smtp.host || "",
            port: String(result.smtp.port || 465),
            secure: Boolean(result.smtp.secure),
            username: result.smtp.username || "",
            fromName: result.smtp.fromName || current.fromName,
            fromEmail: result.smtp.fromEmail || userEmail || "",
            password: "",
          }));
        }
        setNotice(null);
        setLoadedUserId(userId);
        setLoadedRevision(settingsRevision);
      })
      .catch((error) => {
        if (active) {
          setNotice({ ok: false, text: error.message || "Impossibile leggere la configurazione email." });
          setLoadedUserId(userId);
          setLoadedRevision(settingsRevision);
        }
      });

    return () => { active = false; };
  }, [userId, userEmail, connectionError, settingsRevision]);

  const setSmtpField = (key, value) => {
    setSmtp((current) => ({ ...current, [key]: value }));
    setTested(false);
  };

  const connectGoogle = async () => {
    if (!user) return;
    setBusy("google");
    setNotice(null);
    try {
      await beginGoogleMailConnection(user, { preferredGoogleEmail: status?.gmail?.email });
    } catch (error) {
      setNotice({ ok: false, text: error.message || "Collegamento Google non riuscito." });
      setBusy("");
    }
  };

  const runSmtpTest = async () => {
    setBusy("test");
    setNotice(null);
    try {
      await mailService.testSmtp({ ...smtp, port: Number(smtp.port) });
      setTested(true);
      setNotice({ ok: true, text: `Email di test inviata a ${user.email}.` });
    } catch (error) {
      setNotice({ ok: false, text: error.message || "Test SMTP non riuscito." });
    } finally {
      setBusy("");
    }
  };

  const saveSmtp = async () => {
    if (!tested) {
      setNotice({ ok: false, text: "Invia prima un’email di test con questi parametri." });
      return;
    }
    setBusy("save");
    setNotice(null);
    try {
      const result = await mailService.saveSmtp({ ...smtp, port: Number(smtp.port) });
      setStatus(result);
      setSmtp((current) => ({ ...current, password: "" }));
      setTested(false);
      setNotice({ ok: true, text: "Configurazione SMTP salvata in modo cifrato." });
    } catch (error) {
      setNotice({ ok: false, text: error.message || "Salvataggio SMTP non riuscito." });
    } finally {
      setBusy("");
    }
  };

  const disconnect = async (provider) => {
    setBusy(`disconnect-${provider}`);
    setNotice(null);
    try {
      const result = await mailService.disconnect(provider);
      setStatus(result);
      if (provider === "gmail") {
        try {
          window.localStorage.removeItem("carol-google-mail-consent");
        } catch {
          // The server-side disconnect still succeeds when browser storage is unavailable.
        }
      }
      setNotice({ ok: true, text: provider === "gmail" ? "Account Google scollegato." : "Configurazione SMTP rimossa." });
    } catch (error) {
      setNotice({ ok: false, text: error.message || "Disconnessione non riuscita." });
    } finally {
      setBusy("");
    }
  };

  const smtpPort = Number(smtp.port);
  const blockedSmtpPort = smtpPort === 25 || smtpPort === 587;
  const canTestSmtp = Boolean(
    user &&
    smtp.host.trim() &&
    Number.isInteger(smtpPort) &&
    smtpPort > 0 &&
    smtpPort <= 65535 &&
    !blockedSmtpPort &&
    smtp.username.trim() &&
    (smtp.password || status?.smtp?.configured) &&
    smtp.fromEmail.trim()
  );
  const disabled = !user || loading || Boolean(busy);
  const mailReady = status?.gmail?.status === "connected" ||
    (status?.gmail?.status !== "expired" && Boolean(status?.smtp?.configured));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-medium text-white">Invio promemoria email</h3>
          <p className="text-xs text-slate-500 mt-1">
            Gmail ha priorità su SMTP. Le credenziali SMTP vengono cifrate lato server; nessun invio è automatico.
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
          mailReady
            ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
            : "border-white/10 text-slate-500"
        }`}>
          {loading ? "Verifica…" : mailReady ? "Invio pronto" : "Da configurare"}
        </span>
      </div>

      {connectionError && user && (
        <div role="alert" className="mb-3 rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3 text-xs text-rose-200">
          {connectionError}
        </div>
      )}

      {loading && <p role="status" className="text-xs text-slate-400">Verifica configurazione email…</p>}
      {notice && (
        <p role={notice.ok ? "status" : "alert"} className={`mb-3 rounded-xl border p-3 text-xs ${
          notice.ok
            ? "border-emerald-400/25 bg-emerald-500/[0.07] text-emerald-200"
            : "border-rose-400/25 bg-rose-500/[0.07] text-rose-200"
        }`}>
          {notice.text}
        </p>
      )}

      {!loading && (
        <div className="space-y-4">
          <section className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-medium text-white">Gmail per l’invio</h4>
                <p className="mt-1 text-xs text-slate-400">
                  {status?.gmail?.email
                    ? `Mittente Gmail: ${status.gmail.email}`
                    : "Nessun account Gmail collegato per l’invio."}
                </p>
                {status?.gmail?.status === "expired" && (
                  <p role="alert" className="mt-2 text-xs text-amber-200">
                    Il token Google è scaduto. Ricollega l’account; in modalità OAuth Testing può scadere dopo 7 giorni.
                  </p>
                )}
              </div>
              <span className={`rounded-full border px-2 py-1 text-[11px] ${
                status?.gmail?.status === "connected"
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                  : status?.gmail?.status === "expired"
                    ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                    : "border-white/10 text-slate-500"
              }`}>
                {status?.gmail?.status === "connected" ? "collegato" : status?.gmail?.status === "expired" ? "da ricollegare" : "non collegato"}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {googleIdentity && status?.gmail?.status !== "connected" && (
                <BtnPrimary onClick={connectGoogle} disabled={disabled}>
                  {busy === "google"
                    ? <span className="flex items-center gap-2"><Spinner />Collego Google…</span>
                    : status?.gmail?.status === "expired" ? "Ricollega Gmail" : "Concedi accesso Gmail"}
                </BtnPrimary>
              )}
              {status?.gmail?.status === "connected" && (
                <BtnGhost onClick={() => disconnect("gmail")} disabled={disabled}>
                  Rimuovi Gmail per invio
                </BtnGhost>
              )}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              {googleIdentity
                ? "L’indirizzo Google verificato sarà il mittente dei promemoria; l’email principale C.A.R.O.L. resterà invariata."
                : "Collega Google qui sopra per abilitarlo sia come accesso alternativo sia come mittente Gmail. Puoi usare un’email diversa da quella C.A.R.O.L."}
            </p>
          </section>

          <div className="pt-1">
            <button
              type="button"
              aria-expanded={smtpExpanded}
              aria-controls="smtp-settings-fields"
              onClick={() => setSmtpExpanded((expanded) => !expanded)}
              className="flex w-full items-center gap-2 text-left text-[11px] uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${smtpExpanded ? "rotate-0" : "-rotate-90"}`}
                aria-hidden="true"
              />
              <span>SMTP manuale</span>
              <span className={`ml-auto rounded-full border px-2 py-1 normal-case tracking-normal ${
                status?.smtp?.configured
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                  : "border-white/10 text-slate-500"
              }`}>
                {status?.smtp?.configured ? "configurato" : "opzionale"}
              </span>
            </button>

            <div id="smtp-settings-fields" hidden={!smtpExpanded} className="mt-3 space-y-3">
              <p className="text-xs text-slate-400">
                Alternativa a Gmail, per App Password o altri provider. Il mittente SMTP deve corrispondere all’email C.A.R.O.L.; il test viene inviato a {user.email}.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Host</Label>
                  <Input value={smtp.host} onChange={(event) => setSmtpField("host", event.target.value)} placeholder="smtp.gmail.com" autoComplete="url" />
                </div>
                <div>
                  <Label>Porta</Label>
                  <Input type="number" min="1" max="65535" value={smtp.port} onChange={(event) => setSmtpField("port", event.target.value)} />
                </div>
                <div>
                  <Label>Username</Label>
                  <Input value={smtp.username} onChange={(event) => setSmtpField("username", event.target.value)} autoComplete="username" />
                </div>
                <div>
                  <Label>Password o App Password</Label>
                  <Input
                    type="password"
                    value={smtp.password}
                    onChange={(event) => setSmtpField("password", event.target.value)}
                    placeholder={status?.smtp?.configured ? "Vuoto per mantenere quella salvata" : ""}
                    autoComplete="new-password"
                  />
                </div>
                <div>
                  <Label>Nome mittente</Label>
                  <Input value={smtp.fromName} onChange={(event) => setSmtpField("fromName", event.target.value)} autoComplete="name" />
                </div>
                <div>
                  <Label>Email mittente</Label>
                  <Input type="email" value={smtp.fromEmail} onChange={(event) => setSmtpField("fromEmail", event.target.value)} autoComplete="email" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={smtp.secure}
                  onChange={(event) => setSmtpField("secure", event.target.checked)}
                  className="rounded border-white/10 bg-white/5 text-indigo-400 focus:ring-indigo-400/30"
                />
                Connessione SSL/TLS diretta (es. porta 465)
              </label>
              {blockedSmtpPort && (
                <p role="alert" className="text-xs text-amber-200">
                  Supabase Edge Functions non consentono connessioni in uscita sulle porte SMTP 25 e 587. Usa una porta supportata dal provider, ad esempio 465 SSL.
                </p>
              )}
              {smtp.fromEmail.trim().toLowerCase() !== user.email?.trim().toLowerCase() && smtp.fromEmail.trim() && (
                <p role="alert" className="text-xs text-amber-200">
                  L’indirizzo mittente deve coincidere con quello del tuo account C.A.R.O.L.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <BtnPrimary onClick={runSmtpTest} disabled={disabled || !canTestSmtp}>
                  {busy === "test" ? <span className="flex items-center gap-2"><Spinner />Invio test…</span> : "Invia email di test"}
                </BtnPrimary>
                <BtnGhost onClick={saveSmtp} disabled={disabled || !tested}>
                  {busy === "save" ? <span className="flex items-center gap-2"><Spinner />Salvataggio…</span> : "Salva configurazione SMTP"}
                </BtnGhost>
                {status?.smtp?.configured && (
                  <BtnGhost onClick={() => disconnect("smtp")} disabled={disabled}>
                    Scollega SMTP
                  </BtnGhost>
                )}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Configura Gmail o SMTP per abilitare l’invio manuale. Nessun promemoria viene inviato automaticamente.
          </p>
        </div>
      )}
    </div>
  );
}

function SyncSettings({ data, syncCfg, saveSyncCfg, syncState, pushNow, pullNow, pendingPush }) {
  return (
    <Card className="p-5 mb-4" hover={false} delay={30}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-display text-white">Sincronizzazione Cloud</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Salva i dati su Google Sheets o Supabase.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            className="sr-only peer"
            checked={syncCfg.enabled}
            onChange={(e) =>
              saveSyncCfg({ ...syncCfg, enabled: e.target.checked })
            }
          />
          <div className="w-9 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border-white after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-400"></div>
        </label>
      </div>

      {syncCfg.enabled && (
        <div
          className="space-y-3 mt-4 pt-4 border-t border-white/5"
          style={{ animation: "fadeIn .3s both" }}
        >
          <div>
            <Label>Database Remoto</Label>
            <Select
              value={syncCfg.provider || "sheets"}
              onChange={(e) =>
                saveSyncCfg({ ...syncCfg, provider: e.target.value })
              }
            >
              <option value="sheets">Google Sheets (Apps Script)</option>
              <option value="supabase">Supabase (PostgreSQL)</option>
            </Select>
          </div>

          {!syncCfg.provider || syncCfg.provider === "sheets" ? (
            <div
              className="grid sm:grid-cols-2 gap-3"
              style={{ animation: "fadeIn .2s both" }}
            >
              <div>
                <Label>URL App Web (Google)</Label>
                <Input
                  value={syncCfg.url || ""}
                  onChange={(e) =>
                    saveSyncCfg({ ...syncCfg, url: e.target.value })
                  }
                  placeholder="https://script.google.com/..."
                />
              </div>
              <div>
                <Label>Token Sicurezza</Label>
                <Input
                  type="password"
                  value={syncCfg.token || ""}
                  onChange={(e) =>
                    saveSyncCfg({ ...syncCfg, token: e.target.value })
                  }
                  placeholder="Il tuo token segreto"
                />
              </div>
            </div>
          ) : (
            <div
              className="grid sm:grid-cols-2 gap-3"
              style={{ animation: "fadeIn .2s both" }}
            >
              <div>
                <Label>Supabase Project URL</Label>
                <Input
                  value={syncCfg.supabaseUrl || ""}
                  onChange={(e) =>
                    saveSyncCfg({ ...syncCfg, supabaseUrl: e.target.value })
                  }
                  placeholder="https://xyz.supabase.co"
                />
              </div>
              <div>
                <Label>Anon Public Key</Label>
                <Input
                  type="password"
                  value={syncCfg.supabaseKey || ""}
                  onChange={(e) =>
                    saveSyncCfg({ ...syncCfg, supabaseKey: e.target.value })
                  }
                  placeholder="eyJh..."
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  syncState === "error"
                    ? "bg-rose-400"
                    : pendingPush
                    ? "bg-amber-400"
                    : syncState === "ok"
                    ? "bg-emerald-400"
                    : "bg-slate-500"
                }`}
              ></span>
              {syncState === "pulling"
                ? "Lettura..."
                : syncState === "pushing"
                ? "Scrittura..."
                : syncState === "error"
                ? "Errore di sync"
                : pendingPush
                ? "In attesa..."
                : syncCfg.lastSync
                ? `Sincronizzato (${new Date(
                    syncCfg.lastSync
                  ).toLocaleDateString("it-IT")} ${new Date(
                    syncCfg.lastSync
                  ).toLocaleTimeString("it-IT", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })})`
                : "Mai sincronizzato"}
            </div>
            <div className="flex gap-2">
              <BtnGhost
                onClick={pullNow}
                disabled={syncState === "pulling" || syncState === "pushing"}
                className="py-1.5! text-xs!"
              >
                ⬇ Ricevi
              </BtnGhost>
              <BtnPrimary
                onClick={() => pushNow(data, false)}
                disabled={syncState === "pulling" || syncState === "pushing"}
                className="py-1.5! text-xs!"
              >
                ⬆ Invia
              </BtnPrimary>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer mt-2 w-max">
            <input
              type="checkbox"
              className="rounded border-white/10 bg-white/5 text-indigo-400 focus:ring-indigo-400/30"
              checked={syncCfg.autoPush !== false}
              onChange={(e) =>
                saveSyncCfg({ ...syncCfg, autoPush: e.target.checked })
              }
            />
            <span className="text-xs text-slate-400">
              Invia automaticamente le modifiche al database (Auto-Push)
            </span>
          </label>
        </div>
      )}
    </Card>
  );
}
