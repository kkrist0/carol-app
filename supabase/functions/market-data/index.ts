import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { previousClose } from "../_shared/previous-close.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const cache = new Map<string, { expiresAt: number; value: unknown }>();
const requestsByUser = new Map<string, number[]>();
const maxRequestsPerMinute = 120;
const cacheTtlMs = 60_000;
const maxCacheEntries = 500;

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validSymbol(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9.^=_-]{1,32}$/.test(value);
}

async function fetchWithTimeout(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CAROL personal finance app" },
    });
  } finally {
    clearTimeout(timeout);
  }
}

function yahooRange(days: number) {
  if (days <= 35) return "1mo";
  if (days <= 100) return "3mo";
  if (days <= 200) return "6mo";
  if (days <= 400) return "1y";
  return "5y";
}

function cacheResult(key: string, value: unknown) {
  if (cache.size >= maxCacheEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + cacheTtlMs });
}

async function yahoo(symbol: string, action: string, days: number) {
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
  url.searchParams.set("range", yahooRange(days));
  url.searchParams.set("interval", "1d");
  const response = await fetchWithTimeout(url.toString());
  if (!response.ok) return { error: `Yahoo Finance ha risposto con stato ${response.status}.`, tipo: response.status === 404 ? "nonTrovato" : "rete", status: response.status };

  const json = await response.json();
  const result = json?.chart?.result?.[0];
  if (!result) return { error: "Simbolo non trovato su Yahoo Finance.", tipo: "nonTrovato", status: 404 };

  const meta = result.meta || {};
  const closes = result.indicators?.quote?.[0]?.close || [];
  const storico = (result.timestamp || []).flatMap((timestamp: number, index: number) => {
    const prezzo = closes[index];
    return prezzo == null ? [] : [{ data: new Date(timestamp * 1000).toISOString().slice(0, 10), prezzo }];
  });
  if (action === "history") return { storico, valuta: meta.currency || "EUR" };

  const prezzo = Number(meta.regularMarketPrice);
  if (!Number.isFinite(prezzo) || prezzo <= 0) return { error: "Yahoo Finance non ha restituito un prezzo.", tipo: "vuoto", status: 502 };
  // chartPreviousClose è la chiusura di inizio periodo (mesi fa), non quella di ieri
  const giorno = new Date((meta.regularMarketTime || Date.now() / 1000) * 1000).toISOString().slice(0, 10);
  const precedente = Number(previousClose(storico, giorno));
  return {
    prezzo,
    variazione: precedente > 0 ? ((prezzo - precedente) / precedente) * 100 : null,
    valuta: meta.currency || "EUR",
    fonte: "Yahoo Finance",
    storico,
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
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
