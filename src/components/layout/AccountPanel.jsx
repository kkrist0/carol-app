import { hasGoogleIdentity } from "../../services/googleMailAuth";
import { LogOut, RefreshCw, Settings } from "lucide-react";
import { GoogleMark } from "../auth/GoogleMark";
import { Spinner } from "../ui/Spinner";

/** Una sola riga di stato: il salvataggio nel browser conta solo mentre è in corso o se fallisce. */
function dataStatus({ saveState, syncState, pendingPush, lastSync, hasRemote }) {
  if (saveState === "error") return ["Errore di salvataggio", "bg-down"];
  if (saveState === "saving") return ["Salvataggio…", "animate-pulse bg-warn"];
  if (!hasRemote) return ["Salvato sul dispositivo", "bg-up"];
  if (syncState === "pulling") return ["Aggiornamento…", "animate-pulse bg-warn"];
  if (syncState === "pushing") return ["Sincronizzazione…", "animate-pulse bg-warn"];
  if (syncState === "error") return ["Errore di sincronizzazione", "bg-down"];
  if (pendingPush) return ["Invio in attesa", "animate-pulse bg-warn"];
  if (syncState === "ok" || lastSync) return ["Sincronizzato", "bg-up"];
  return ["Non ancora sincronizzato", "bg-muted"];
}

function Avatar({ user }) {
  const isGoogleUser = hasGoogleIdentity(user);
  return (
    <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${isGoogleUser ? "bg-white" : "bg-field-muted text-ink"}`}>
      {isGoogleUser ? <GoogleMark className="h-4 w-4" /> : (user.email || "A").charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Il fondo del menu, su computer e telefono: impostazioni e uscita come righe del menu, sotto account e
 * stato dei dati (toccandolo si rilegge dal cloud). Niente riquadri: basta la linea che lo separa dalle sezioni.
 * `touch` allinea righe e colonne a quelle del menu del telefono.
 */
export function AccountPanel({ user, onSignOut, signOutError, status, settingsActive, onSettings, touch }) {
  const [label, dot] = dataStatus(status);
  const busy = status.syncState === "pulling" || status.syncState === "pushing";
  const Tag = status.hasRemote ? "button" : "div";
  // icone e testi cadono sulle stesse colonne delle voci del menu sopra
  const row = `flex w-full items-center gap-3 rounded-full text-left text-[15px] transition-colors ${touch ? "min-h-11 border border-transparent px-4" : "min-h-10 px-3"}`;
  const idle = `${touch ? "text-ink active:bg-field-muted" : "text-muted hover:text-ink"} hover:bg-field-muted`;

  return (
    <div className="border-t border-line pt-2">
      <div className={touch ? "grid grid-cols-[3fr_2fr] gap-2 min-[360px]:grid-cols-2" : "flex flex-col gap-1"}>
        <button
          type="button"
          onClick={onSettings}
          aria-current={settingsActive ? "page" : undefined}
          className={`${row} ${settingsActive ? "bg-accent-soft font-semibold text-accent-ink" : idle}`}
        >
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          Impostazioni
        </button>
        {user && onSignOut && (
          <button type="button" onClick={onSignOut} title="Esci dall’account" className={`${row} ${idle} hover:text-down`}>
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Esci
          </button>
        )}
      </div>

      <Tag
        {...(status.hasRemote && { type: "button", onClick: status.onRefresh, disabled: busy, title: "Rileggi i dati dal cloud" })}
        className={`mt-1 flex w-full items-center gap-2 rounded-2xl py-2 text-left ${touch ? "border border-transparent pl-3 pr-4" : "pl-2 pr-3"} ${status.hasRemote ? "transition-colors hover:bg-field-muted disabled:cursor-wait" : ""}`}
      >
        {user ? <Avatar user={user} /> : <span className="w-6 shrink-0" />}
        <span className="min-w-0 flex-1">
          {user && <span className="block truncate text-[13px] text-ink" title={user.email}>{user.email || "Account personale"}</span>}
          <span role="status" className="flex items-center gap-2 text-xs text-muted">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
            {label}
          </span>
        </span>
        {status.hasRemote && (busy ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />)}
      </Tag>

      {signOutError && <p role="alert" className="mt-1 px-3 text-xs text-down">{signOutError}</p>}
    </div>
  );
}
