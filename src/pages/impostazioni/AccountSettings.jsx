import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Chip } from "../../components/ui/Typography";
import { Spinner } from "../../components/ui/Spinner";
import { GoogleMark } from "../../components/auth/GoogleMark";
import { beginGoogleMailConnection, forgetGoogleMailConsent, hasGoogleIdentity } from "../../services/googleMailAuth";
import { mailService } from "../../services/mail";

// Come si accede e da dove partono i promemoria: collegare Google vale per entrambe le cose.
export function AccountSettings({ user, onSignOut, signOutError, connectionError, settingsRevision = 0 }) {
  const [mail, setMail] = useState({ key: null, gmail: null, error: "" });
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const key = `${user.id}:${settingsRevision}`;
  const loading = mail.key !== key;

  useEffect(() => {
    let active = true;
    mailService.getSettings()
      .then((result) => { if (active) setMail({ key, gmail: result.gmail, error: "" }); })
      .catch((error) => { if (active) setMail({ key, gmail: null, error: error.message || "Impossibile verificare l’invio da Gmail." }); });
    return () => { active = false; };
  }, [key, connectionError]);

  const hasPassword = user.app_metadata?.providers?.includes("email") ||
    user.identities?.some((identity) => identity.provider === "email");
  const googleIdentity = hasGoogleIdentity(user);
  const connected = mail.gmail?.status === "connected";
  const expired = mail.gmail?.status === "expired";
  const linked = googleIdentity || connected || expired;
  const googleEmail = mail.gmail?.email ||
    user.identities?.find((identity) => identity.provider === "google")?.identity_data?.email;

  const connect = async () => {
    setBusy("connect");
    setActionError("");
    try {
      await beginGoogleMailConnection(user, { preferredGoogleEmail: mail.gmail?.email });
    } catch (error) {
      setActionError(error.message || "Collegamento Google non riuscito.");
      setBusy("");
    }
  };

  const disconnect = async () => {
    setBusy("disconnect");
    setActionError("");
    try {
      const result = await mailService.disconnectGmail();
      forgetGoogleMailConsent();
      setMail({ key, gmail: result.gmail, error: "" });
    } catch (error) {
      setActionError(error.message || "Disattivazione non riuscita.");
    } finally {
      setBusy("");
    }
  };

  const connectButton = (label, Button = BtnGhost) => (
    <Button onClick={connect} disabled={Boolean(busy)} className="mt-3">
      {busy === "connect" ? <Spinner /> : <GoogleMark className="h-4 w-4" />}{label}
    </Button>
  );

  let google = null;
  if (expired) {
    google = <>
      <p role="alert" className="mt-1 text-sm text-warn">L’accesso a Gmail è scaduto: i promemoria non partono finché non ricolleghi.</p>
      {connectButton("Ricollega Google", BtnPrimary)}
    </>;
  } else if (connected) {
    google = <>
      <p className="mt-1 text-sm text-muted">I promemoria partono da questo indirizzo, solo quando li invii tu.</p>
      <BtnGhost onClick={disconnect} disabled={Boolean(busy)} className="mt-3">
        {busy === "disconnect" && <Spinner />}Disattiva promemoria
      </BtnGhost>
    </>;
  } else if (!linked) {
    google = <>
      <p className="mt-1 text-sm text-muted">Accedi anche con Google e invia i promemoria dal tuo Gmail. Può avere un indirizzo diverso da quello dell’account.</p>
      {connectButton("Collega Google")}
    </>;
  } else if (!mail.error) {
    google = <>
      <p className="mt-1 text-sm text-muted">Per inviare i promemoria serve il permesso di usare Gmail.</p>
      {connectButton("Attiva i promemoria")}
    </>;
  }

  return (
    <Card className="divide-y divide-line px-4 sm:px-5">
      {hasPassword && (
        <LoginRow
          icon={<Mail className="h-5 w-5 text-muted" aria-hidden="true" />}
          title="Email e password"
          chip={<Chip tone="up">Attivo</Chip>}
          address={user.email}
        />
      )}
      <LoginRow
        icon={<GoogleMark className="h-5 w-5" />}
        title="Google"
        chip={loading
          ? <Chip>Verifica…</Chip>
          : <Chip tone={expired ? "down" : linked ? "up" : "muted"}>{expired ? "Da ricollegare" : linked ? "Collegato" : "Non collegato"}</Chip>}
        address={linked ? googleEmail : null}
      >
        {!loading && google}
        {[connectionError, mail.error, actionError].filter(Boolean).map((message) => (
          <p key={message} role="alert" className="mt-2 text-sm text-down">{message}</p>
        ))}
      </LoginRow>
      <div className="py-4">
        <BtnGhost onClick={onSignOut}>Esci dall’account</BtnGhost>
        {signOutError && <p role="alert" className="mt-2 text-sm text-down">{signOutError}</p>}
      </div>
    </Card>
  );
}

function LoginRow({ icon, title, chip, address, children }) {
  return (
    <div className="flex gap-3 py-4">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          {chip}
        </div>
        {address && <p className="break-all text-sm text-muted">{address}</p>}
        {children}
      </div>
    </div>
  );
}
