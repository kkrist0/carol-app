import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "../../services/supabase";
import { GoogleMark } from "./GoogleMark";
import { Logo } from "../layout/Logo";
import { Input } from "../ui/Forms";
import { BtnPrimary } from "../ui/Buttons";
import { authErrorMessage } from "../../utils/authErrors";

export function AuthScreen({ initialMode = "login", onPasswordUpdated }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visibile, setVisibile] = useState(false);

  const cambia = (nuovo) => { setMode(nuovo); setError(""); setMessage(""); };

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
      setError(authErrorMessage(authError));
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
        // senza ?page= l'app si apre sul Riepilogo
        options: { redirectTo: window.location.origin + window.location.pathname },
      });
      if (authError) throw authError;
    } catch (authError) {
      setError(authErrorMessage(authError));
      setBusy(false);
    }
  };

  const title = mode === "signup" ? "Crea il tuo account" : mode === "reset" ? "Reimposta la password" : mode === "new-password" ? "Scegli una nuova password" : "Bentornato";

  return (
    <main className="min-h-screen bg-page text-ink flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-7">
        <p className="flex items-center gap-2"><Logo size={32} /><span className="font-display text-xl text-ink">Carol</span></p>
        <h1 className="mt-6 font-display text-2xl text-ink">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          {mode === "signup" ? "Conti e movimenti tuoi, separati da quelli degli altri e uguali su tutti i tuoi dispositivi."
            : mode === "reset" ? "Scrivi la tua email: ti mandiamo un link per sceglierne una nuova."
            : mode === "new-password" ? "Sostituirà quella usata finora."
            : "Accedi ai tuoi dati finanziari personali, sincronizzati in modo sicuro."}
        </p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          {mode !== "new-password" && (
            <label className="block text-sm text-ink">
              Email
              <Input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 py-3"
              />
            </label>
          )}
          {mode !== "reset" && (
            <div>
              <label htmlFor="password" className="block text-sm text-ink">Password</label>
              <div className="relative mt-2">
                <Input
                  id="password"
                  type={visibile ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  // Edge ha un suo occhio: senza nasconderlo sarebbero due
                  className="py-3 pr-12 [&::-ms-reveal]:hidden"
                />
                <button
                  type="button"
                  // il campo tiene il fuoco: su telefono la tastiera non si chiude
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setVisibile(!visibile)}
                  aria-label={visibile ? "Nascondi password" : "Mostra password"}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-full text-muted hover:text-ink"
                >
                  {visibile ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {mode !== "login" && <p className="mt-1 text-xs text-muted">Almeno 8 caratteri.</p>}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-down">{error}</p>}
          {message && <p role="status" className="text-sm text-up">{message}</p>}
          <BtnPrimary type="submit" disabled={busy} className="w-full py-3 text-body">
            {busy ? "Attendi…" : mode === "signup" ? "Registrati" : mode === "reset" ? "Invia link" : mode === "new-password" ? "Aggiorna password" : "Accedi"}
          </BtnPrimary>
        </form>

        {mode !== "reset" && mode !== "new-password" && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />
              oppure
              <span className="h-px flex-1 bg-line" />
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={busy}
              className="flex w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-4 py-3 text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-[#f8faff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285f4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <GoogleMark className="h-5 w-5 shrink-0" />
              {busy ? "Connessione a Google…" : "Accedi con Google"}
            </button>
          </>
        )}

        {mode !== "new-password" && <div className="mt-2 -mb-2 flex flex-wrap justify-between gap-2 text-sm text-muted [&>button]:min-h-11">
          {mode === "login" ? (
            <>
              <button type="button" onClick={() => cambia("signup")} className="hover:text-ink">Crea account</button>
              <button type="button" onClick={() => cambia("reset")} className="hover:text-ink">Password dimenticata?</button>
            </>
          ) : (
            <button type="button" onClick={() => cambia("login")} className="hover:text-ink">Torna all’accesso</button>
          )}
        </div>}
      </section>
    </main>
  );
}
