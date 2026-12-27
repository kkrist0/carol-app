import { useState, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Chip } from "../../components/ui/Typography";
import { Input, Label } from "../../components/ui/Forms";
import { Spinner } from "../../components/ui/Spinner";
import { supabaseConfigured } from "../../services/supabase";
import { mailService } from "../../services/mail";
import { beginGoogleMailConnection } from "../../services/googleMailAuth";

export function MailSettings({ user, connectionError, settingsRevision = 0 }) {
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
          <h3 className="text-sm font-medium text-ink">Invio promemoria email</h3>
          <p className="text-xs text-muted mt-1">
            Gmail ha priorità su SMTP. Le credenziali SMTP vengono cifrate lato server; nessun invio è automatico.
          </p>
        </div>
        <Chip tone={mailReady ? "up" : "muted"}>{loading ? "Verifica…" : mailReady ? "Invio pronto" : "Da configurare"}</Chip>
      </div>

      {connectionError && user && (
        <div role="alert" className="mb-3 rounded-[10px] border border-down/40 bg-down/10 p-3 text-xs text-down">
          {connectionError}
        </div>
      )}

      {loading && <p role="status" className="text-xs text-muted">Verifica configurazione email…</p>}
      {notice && (
        <p role={notice.ok ? "status" : "alert"} className={`mb-3 rounded-[10px] border p-3 text-xs ${
          notice.ok
            ? "border-up/40 bg-up/10 text-up"
            : "border-down/40 bg-down/10 text-down"
        }`}>
          {notice.text}
        </p>
      )}

      {!loading && (
        <div className="space-y-4">
          <section className="rounded-[10px] border border-line bg-raised p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-medium text-ink">Gmail per l’invio</h4>
                <p className="mt-1 text-xs text-muted">
                  {status?.gmail?.email
                    ? `Mittente Gmail: ${status.gmail.email}`
                    : "Nessun account Gmail collegato per l’invio."}
                </p>
                {status?.gmail?.status === "expired" && (
                  <p role="alert" className="mt-2 text-xs text-warn">
                    Il token Google è scaduto. Ricollega l’account; in modalità OAuth Testing può scadere dopo 7 giorni.
                  </p>
                )}
              </div>
              <Chip tone={status?.gmail?.status === "connected" ? "up" : "muted"}>
                {status?.gmail?.status === "connected" ? "Collegato" : status?.gmail?.status === "expired" ? "Da ricollegare" : "Non collegato"}
              </Chip>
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
            <p className="mt-2 text-xs text-muted">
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
              className="flex min-h-11 w-full items-center gap-2 text-left text-sm text-muted transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${smtpExpanded ? "rotate-0" : "-rotate-90"}`}
                aria-hidden="true"
              />
              <span>SMTP manuale</span>
              <span className="ml-auto">
                <Chip tone={status?.smtp?.configured ? "up" : "muted"}>{status?.smtp?.configured ? "Configurato" : "Facoltativo"}</Chip>
              </span>
            </button>

            <div id="smtp-settings-fields" hidden={!smtpExpanded} className="mt-3 space-y-3">
              <p className="text-xs text-muted">
                Alternativa a Gmail, per App Password o altri provider. Il mittente SMTP deve corrispondere all’email C.A.R.O.L.; il test viene inviato a {user.email}.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <label className="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={smtp.secure}
                  onChange={(event) => setSmtpField("secure", event.target.checked)}
                  className="rounded border-line bg-raised text-accent-ink focus:ring-accent"
                />
                Connessione SSL/TLS diretta (es. porta 465)
              </label>
              {blockedSmtpPort && (
                <p role="alert" className="text-xs text-warn">
                  Supabase Edge Functions non consentono connessioni in uscita sulle porte SMTP 25 e 587. Usa una porta supportata dal provider, ad esempio 465 SSL.
                </p>
              )}
              {smtp.fromEmail.trim().toLowerCase() !== user.email?.trim().toLowerCase() && smtp.fromEmail.trim() && (
                <p role="alert" className="text-xs text-warn">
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

          <p className="text-xs text-muted">
            Configura Gmail o SMTP per abilitare l’invio manuale. Nessun promemoria viene inviato automaticamente.
          </p>
        </div>
      )}
    </div>
  );
}
