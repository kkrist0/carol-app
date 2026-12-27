import { RefreshCw } from "lucide-react";
import { Spinner } from "../ui/Spinner";

export function PersistenceStatus({
  saveState,
  syncState,
  pendingPush,
  lastSync,
  hasRemote,
  onRefresh,
}) {
  const localLabel =
    saveState === "saving"
      ? "Salvataggio…"
      : saveState === "error"
        ? "Errore di salvataggio"
        : "Salvato in locale";
  const localDot =
    saveState === "saving" ? "animate-pulse bg-warn" : saveState === "error" ? "bg-down" : "bg-up";
  const syncBusy = syncState === "pulling" || syncState === "pushing";
  const cloudLabel =
    syncState === "pulling"
      ? "Lettura dal cloud…"
      : syncState === "pushing"
        ? "Scrittura nel cloud…"
        : syncState === "error"
          ? "Errore di sincronizzazione"
          : pendingPush
            ? "Invio in attesa"
            : syncState === "ok" || lastSync
              ? "Sincronizzato"
              : "Non ancora sincronizzato";
  const cloudDot =
    syncState === "error"
      ? "bg-down"
      : syncBusy || pendingPush
        ? "animate-pulse bg-warn"
        : syncState === "ok" || lastSync
          ? "bg-up"
          : "bg-muted";
  const rowClass = "flex min-h-9 w-full items-center gap-2 rounded-[10px] px-2 text-xs text-muted";

  return (
    <div
      role="group"
      aria-label="Stato dei salvataggi"
      className="space-y-0.5"
    >
      <div
        role="status"
        aria-live="polite"
        className={rowClass}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${localDot}`} />
        <span className="shrink-0 text-ink">Locale</span>
        <span className="min-w-0 flex-1 truncate">{localLabel}</span>
      </div>
      {hasRemote && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={syncBusy}
          title="Rileggi i dati dal cloud"
          aria-label={`Stato cloud: ${cloudLabel}. Attiva per rileggere i dati dal cloud.`}
          className={`${rowClass} text-left hover:bg-field-muted disabled:cursor-wait disabled:opacity-70`}
        >
          {syncBusy ? (
            <Spinner />
          ) : (
            <span className={`h-2 w-2 shrink-0 rounded-full ${cloudDot}`} />
          )}
          <span className="shrink-0 text-ink">Cloud</span>
          <span aria-live="polite" className="min-w-0 flex-1 truncate">
            {cloudLabel}
          </span>
          {!syncBusy && (
            <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
