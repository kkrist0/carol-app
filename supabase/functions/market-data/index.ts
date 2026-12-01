import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

function csvColumns(line: string) {
  return line.split(",").map((value) => value.replace(/^"|"$/g, "").trim());
}

function parseHistoryCsv(text: string) {
  const rows = text.trim().split(/\r?\n/).slice(1);
  return rows.flatMap((row) => {
    const columns = csvColumns(row);
    const prezzo = Number(columns[4]);
    return columns[0] && Number.isFinite(prezzo) && prezzo > 0
      ? [{ data: columns[0], prezzo }]
      : [];
  });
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
  if (action === "history") return { storico };

  const prezzo = Number(meta.regularMarketPrice);
  if (!Number.isFinite(prezzo) || prezzo <= 0) return { error: "Yahoo Finance non ha restituito un prezzo.", tipo: "vuoto", status: 502 };
  const precedente = Number(meta.chartPreviousClose || meta.previousClose);
  return {
    prezzo,
    variazione: precedente > 0 ? ((prezzo - precedente) / precedente) * 100 : null,
    valuta: meta.currency || "EUR",
    fonte: "Yahoo Finance",
    storico,
  };
}

async function stooq(symbol: string, action: string, days: number, currency: string) {
  if (action === "history") {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days);
    const formatDate = (date: Date) => date.toISOString().slice(0, 10).replaceAll("-", "");
    const url = new URL("https://stooq.com/q/d/l/");
    url.searchParams.set("s", symbol);
    url.searchParams.set("d1", formatDate(start));
    url.searchParams.set("d2", formatDate(end));
    url.searchParams.set("i", "d");
    const response = await fetchWithTimeout(url.toString());
    if (!response.ok) return { error: `Stooq ha risposto con stato ${response.status}.`, tipo: "rete", status: response.status };
    return { storico: parseHistoryCsv(await response.text()) };
  }

  const url = new URL("https://stooq.com/q/l/");
  url.searchParams.set("s", symbol);
  url.searchParams.set("f", "sd2t2ohlcv");
  url.searchParams.set("h", "");
  url.searchParams.set("e", "csv");
  const response = await fetchWithTimeout(url.toString());
  if (!response.ok) return { error: `Stooq ha risposto con stato ${response.status}.`, tipo: "rete", status: response.status };
  const lines = (await response.text()).trim().split(/\r?\n/);
  if (lines.length < 2) return { error: "Stooq non ha restituito dati.", tipo: "nonTrovato", status: 404 };
  const columns = csvColumns(lines[1]);
  const prezzo = Number(columns[6]);
  if (!Number.isFinite(prezzo) || prezzo <= 0) return { error: "Simbolo non quotato su Stooq.", tipo: "nonTrovato", status: 404 };
  const apertura = Number(columns[3]);
  return {
    prezzo,
    variazione: apertura > 0 ? ((prezzo - apertura) / apertura) * 100 : null,
    valuta: currency || "EUR",
    fonte: "Stooq",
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

  let input: { provider?: string; action?: string; symbol?: unknown; days?: unknown; currency?: unknown };
  try {
    input = await request.json();
  } catch {
    return respond({ error: "Corpo JSON non valido." }, 400);
  }

  const provider = input.provider;
  const action = input.action;
  if ((provider !== "yahoo" && provider !== "stooq") || (action !== "quote" && action !== "history")) {
    return respond({ error: "Provider o azione non supportati." }, 400);
  }
  if (!validSymbol(input.symbol)) return respond({ error: "Simbolo non valido." }, 400);
  const days = Number.isInteger(input.days) ? Math.min(Math.max(Number(input.days), 1), 1825) : 180;
  const currency = typeof input.currency === "string" && /^[A-Z]{3}$/.test(input.currency) ? input.currency : "EUR";
  const cacheKey = `${provider}:${action}:${input.symbol}:${days}:${currency}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    requestsByUser.set(user.id, [...timestamps, Date.now()]);
    return respond(cached.value);
  }

  requestsByUser.set(user.id, [...timestamps, Date.now()]);
  try {
    const result = provider === "yahoo"
      ? await yahoo(input.symbol, action, days)
      : await stooq(input.symbol, action, days, currency);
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
