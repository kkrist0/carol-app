import { useState } from "react";
import { repository, syncableState } from "../../services/repository";
import { Logo } from "../layout/Logo";
import { BtnGhost, BtnPrimary } from "../ui/Buttons";

export function AccountSetup({ email, legacyData, onComplete, onSignOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const importLocalData = async () => {
    setBusy(true);
    setError("");
    try {
      await repository.push(syncableState(legacyData));
      await repository.saveLocal(legacyData);
      onComplete();
    } catch (importError) {
      setError(importError.message || "Importazione non riuscita.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-page text-ink flex items-center justify-center p-4">
      <section className="w-full max-w-lg rounded-3xl border border-line bg-card p-6 sm:p-7">
        <p className="flex items-center gap-2"><Logo size={32} /><span className="font-display text-xl text-ink">Carol</span></p>
        <h1 className="mt-5 font-display text-2xl text-ink">Configura il tuo spazio</h1>
        <p className="mt-2 text-sm text-muted">
          Account: {email}. I dati del tuo account saranno privati e separati da quelli degli altri utenti.
        </p>
        <p className="mt-5 text-sm text-ink">
          In questo browser sono presenti dati salvati prima dell’accesso. Vuoi importarli nel tuo account?
          La copia locale originale resterà disponibile.
        </p>
        {error && <p role="alert" className="mt-4 text-sm text-down">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <BtnPrimary type="button" disabled={busy} onClick={importLocalData}>
            {busy ? "Importazione…" : "Importa i dati locali"}
          </BtnPrimary>
          <BtnGhost type="button" disabled={busy} onClick={onComplete}>
            Inizia senza importarli
          </BtnGhost>
        </div>
        <button type="button" onClick={onSignOut} className="mt-3 min-h-11 text-sm text-muted hover:text-ink">
          Esci dall’account
        </button>
      </section>
    </main>
  );
}
