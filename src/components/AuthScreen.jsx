import { useState } from "react";
import { supabase } from "../services/supabase";

export function AuthScreen({ initialMode = "login", onPasswordUpdated }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "new-password") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setMessage("Password aggiornata.");
        onPasswordUpdated?.();
      } else if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({ email, password });
        if (authError) throw authError;
        setMessage("Controlla la tua email per confermare la registrazione.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.href.split("#")[0],
        });
        if (authError) throw authError;
        setMessage("Se l’indirizzo è registrato, riceverai un link per reimpostare la password.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
      }
    } catch (authError) {
      setError(authError.message || "Accesso non riuscito.");
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    setError("");
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.href.split("#")[0] },
      });
      if (authError) throw authError;
    } catch (authError) {
      setError(authError.message || "Accesso Google non riuscito.");
      setBusy(false);
    }
  };

  const title = mode === "signup" ? "Crea il tuo account" : mode === "reset" ? "Reimposta la password" : mode === "new-password" ? "Scegli una nuova password" : "Bentornato";

  return (
    <main className="min-h-screen bg-[#0A0C12] text-slate-200 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl">
        <p className="text-xs uppercase tracking-[0.24em] text-indigo-300">C.A.R.O.L.</p>
        <h1 className="mt-3 font-display text-2xl text-white">{title}</h1>
        <p className="mt-2 text-sm text-slate-400">
          Accedi ai tuoi dati finanziari personali, sincronizzati in modo sicuro.
        </p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          {mode !== "new-password" && (
            <label className="block text-sm text-slate-300">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-white outline-none focus:border-indigo-300/60"
              />
            </label>
          )}
          {mode !== "reset" && (
            <label className="block text-sm text-slate-300">
              Password
              <input
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-white outline-none focus:border-indigo-300/60"
              />
            </label>
          )}
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-indigo-400 px-4 py-2.5 font-medium text-slate-950 transition hover:bg-indigo-300 disabled:opacity-50"
          >
            {busy ? "Attendi…" : mode === "signup" ? "Registrati" : mode === "reset" ? "Invia link" : mode === "new-password" ? "Aggiorna password" : "Accedi"}
          </button>
        </form>

        {mode !== "reset" && mode !== "new-password" && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-white/10" />
              oppure
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={busy}
              className="flex w-full items-center justify-center gap-3 rounded-md border border-[#747775] bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-[#f8faff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285f4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5 shrink-0"
                viewBox="0 0 24 24"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.15a11 11 0 0 0 0 9.88l3.69-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.37c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.01 14.97 1 12 1a11 11 0 0 0-9.85 6.06l3.69 2.84C6.71 7.3 9.14 5.37 12 5.37z"
                />
              </svg>
              {busy ? "Connessione a Google…" : "Accedi con Google"}
            </button>
          </>
        )}

        {mode !== "new-password" && <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm text-slate-400">
          {mode === "login" ? (
            <>
              <button type="button" onClick={() => setMode("signup")} className="hover:text-white">Crea account</button>
              <button type="button" onClick={() => setMode("reset")} className="hover:text-white">Password dimenticata?</button>
            </>
          ) : (
            <button type="button" onClick={() => setMode("login")} className="hover:text-white">Torna all’accesso</button>
          )}
        </div>}
      </section>
    </main>
  );
}
