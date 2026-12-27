import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { BtnGhost } from "../../components/ui/Buttons";
import { Spinner } from "../../components/ui/Spinner";
import { GoogleMark } from "../../components/auth/GoogleMark";
import { beginGoogleMailConnection } from "../../services/googleMailAuth";

export function AccountSettings({ user, onSignOut, signOutError, children }) {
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
    <Card className="mb-4 p-4 sm:p-5">
      <h3 className="font-display text-lg text-ink mb-1">Account e sincronizzazione</h3>
      <p className="mb-4 text-sm text-muted">
        Accesso con <b className="text-ink">{loginProvider}</b> ({user.email}). I tuoi dati vengono salvati nel tuo spazio privato Supabase.
      </p>
      {signOutError && <p role="alert" className="mb-3 text-xs text-down">{signOutError}</p>}
      {googleLinked ? (
        <p role="status" className="mb-3 flex items-center gap-2 text-xs text-up">
          <GoogleMark className="h-4 w-4" />
          Account Google collegato per l’accesso.
        </p>
      ) : (
        <div className="mb-3">
          <p className="mb-2 text-xs text-muted">
            Collega l’account Google che vuoi usare per accedere e inviare i promemoria da Gmail. Può avere un’email diversa da quella C.A.R.O.L.; il tuo account principale non cambia. Google richiederà il consenso `gmail.send`.
          </p>
          <BtnGhost onClick={linkGoogle} disabled={linkingGoogle}>
            {linkingGoogle
              ? <span className="flex items-center gap-2"><Spinner />Collego Google…</span>
              : <span className="flex items-center gap-2"><GoogleMark className="h-4 w-4" />Collega account Google</span>}
          </BtnGhost>
          {linkError && <p role="alert" className="mt-2 text-xs text-down">{linkError}</p>}
        </div>
      )}
      <div className="mt-4 border-t border-line pt-4">
        {children}
      </div>
      <BtnGhost onClick={onSignOut}>Esci dall’account</BtnGhost>
    </Card>
  );
}
