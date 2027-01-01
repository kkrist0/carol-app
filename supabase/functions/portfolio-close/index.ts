// Chiusura mensile del portafoglio: la avvia il database nei primi giorni del mese, non l'app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { respond } from "../_shared/mail-http.ts";
import { meseChiuso, simboliDaChiudere, valoreFineMese } from "../_shared/portfolio-close.js";
import { yahoo } from "../_shared/yahoo.ts";

type Punto = { data: string; prezzo: number };

/** Chiusure dell'ultimo mese: vuote se il simbolo non esiste o non è in euro, `null` se conviene riprovare. */
async function chiusure(simbolo: string): Promise<Punto[] | null> {
  try {
    const esito = await yahoo(simbolo, "history", 35);
    if (esito.error) return esito.tipo === "nonTrovato" ? [] : null;
    return esito.valuta === "EUR" ? esito.storico ?? [] : [];
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return respond({ error: "Metodo non supportato." }, 405);
  const key = request.headers.get("x-carol-key");
  if (!key) return respond({ error: "Accesso negato." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return respond({ error: "Servizio non configurato." }, 500);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // la chiave la controlla il database, che è l'unico a conoscerla
  const { data: stati, error } = await admin.rpc("portfolio_close_data", { p_key: key });
  if (error) {
    if (error.code === "42501") return respond({ error: "Accesso negato." }, 401);
    console.error("Lettura dei portafogli non riuscita", error.code);
    return respond({ error: "Lettura dei portafogli non riuscita." }, 500);
  }

  const mese = meseChiuso(new Date());
  const storici = new Map<string, Punto[] | null>();
  // shortcut: un simbolo alla volta, in parallelo a gruppi quando saranno più di un centinaio
  for (const simbolo of simboliDaChiudere(stati, mese)) storici.set(simbolo, await chiusure(simbolo));

  const esito = { mese, salvati: 0, invariati: 0, saltati: 0, errori: 0 };
  for (const stato of stati) {
    const valore = valoreFineMese(stato, mese, storici);
    if (valore === null) { esito.saltati++; continue; }
    const { data: salvato, error: erroreSalva } = await admin.rpc("save_month_snapshot", {
      p_user_id: stato.userId, p_month: mese, p_value: valore,
    });
    if (erroreSalva) { console.error("Salvataggio non riuscito", erroreSalva.code); esito.errori++; }
    else if (salvato) esito.salvati++;
    else esito.invariati++;
  }
  console.log("Chiusura mensile", JSON.stringify(esito));
  return respond(esito);
});
