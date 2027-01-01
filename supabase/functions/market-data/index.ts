import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { respond, respondOptions } from "../_shared/mail-http.ts";
import { validSymbol, yahoo } from "../_shared/yahoo.ts";

const cache = new Map<string, { expiresAt: number; value: unknown }>();
const requestsByUser = new Map<string, number[]>();
const maxRequestsPerMinute = 120;
const cacheTtlMs = 60_000;
const maxCacheEntries = 500;

function cacheResult(key: string, value: unknown) {
  if (cache.size >= maxCacheEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + cacheTtlMs });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return respondOptions();
  if (request.method !== "POST") return respond({ error: "Metodo non supportato." }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return respond({ error: "Accesso richiesto." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return respond({ error: "Servizio non configurato." }, 500);
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await client.auth.getUser(token);
  if (authError || !user) return respond({ error: "Sessione non valida." }, 401);

  const now = Date.now();
  for (const [cachedKey, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(cachedKey);
  }
  for (const [userId, userRequests] of requestsByUser) {
    if (!userRequests.some((timestamp) => now - timestamp < 60_000)) requestsByUser.delete(userId);
  }
  const timestamps = (requestsByUser.get(user.id) || []).filter((ts) => now - ts < 60_000);
  if (timestamps.length >= maxRequestsPerMinute) return respond({ error: "Limite richieste raggiunto. Riprova tra un minuto.", tipo: "limite" }, 429);

  let input: { provider?: string; action?: string; symbol?: unknown; days?: unknown };
  try {
    input = await request.json();
  } catch {
    return respond({ error: "Corpo JSON non valido." }, 400);
  }

  const provider = input.provider;
  const action = input.action;
  if (provider !== "yahoo" || (action !== "quote" && action !== "history")) {
    return respond({ error: "Provider o azione non supportati." }, 400);
  }
  if (!validSymbol(input.symbol)) return respond({ error: "Simbolo non valido." }, 400);
  const days = Number.isInteger(input.days) ? Math.min(Math.max(Number(input.days), 1), 1825) : 180;
  const cacheKey = `${provider}:${action}:${input.symbol}:${days}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    requestsByUser.set(user.id, [...timestamps, Date.now()]);
    return respond(cached.value);
  }

  requestsByUser.set(user.id, [...timestamps, Date.now()]);
  try {
    const result = await yahoo(input.symbol, action, days);
    if (result.error) return respond(result, result.status);
    cacheResult(cacheKey, result);
    return respond(result);
  } catch (error) {
    const timeout = error instanceof Error && error.name === "AbortError";
    return respond({
      error: timeout ? "Il provider non ha risposto in tempo." : "Provider quotazioni non raggiungibile.",
      tipo: timeout ? "timeout" : "rete",
    }, 502);
  }
});
