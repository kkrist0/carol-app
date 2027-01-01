import { previousClose } from "./previous-close.js";

export function validSymbol(value: unknown): value is string {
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

export async function yahoo(symbol: string, action: string, days: number) {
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
