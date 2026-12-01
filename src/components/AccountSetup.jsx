import { useState } from "react";
import { repository, syncableState } from "../services/repository";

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
    <main className="min-h-screen bg-[#0A0C12] text-slate-200 flex items-center justify-center p-4">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl">
        <p className="text-xs uppercase tracking-[0.24em] text-indigo-300">C.A.R.O.L.</p>
        <h1 className="mt-3 font-display text-2xl text-white">Configura il tuo spazio</h1>
        <p className="mt-2 text-sm text-slate-400">
          Account: {email}. I dati del tuo account saranno privati e separati da quelli degli altri utenti.
        </p>
        <p className="mt-5 text-sm text-slate-300">
          In questo browser sono presenti dati salvati prima dell’accesso. Vuoi importarli nel tuo account?
          La copia locale originale resterà disponibile.
        </p>
        {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={importLocalData}
            className="rounded-xl bg-indigo-400 px-4 py-2.5 font-medium text-slate-950 hover:bg-indigo-300 disabled:opacity-50"
          >
            {busy ? "Importazione…" : "Importa i dati locali"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onComplete}
            className="rounded-xl border border-white/10 px-4 py-2.5 text-slate-200 hover:bg-white/5 disabled:opacity-50"
          >
            Inizia senza importarli
          </button>
        </div>
        <button type="button" onClick={onSignOut} className="mt-5 text-sm text-slate-500 hover:text-white">
          Esci dall’account
        </button>
      </section>
    </main>
  );
}
