import { DEFAULT_EXCHANGE_RATES } from "../config/constants";
import { supabase, supabaseConfigured } from "./supabase";
import { errorBody } from "./functionError";
import { pct as percento } from "../utils/helpers";
import { ETF_CATALOG, catalogoDi, simboloYahoo } from "../../supabase/functions/_shared/etf-catalog.js";

const ASSET_TYPES = ["ETF", "Azione", "Obbligazione", "Fondo", "Crypto", "Altro"];
const AREE = ["Globale", "USA", "Europa", "Emergenti", "Asia", "Italia", "Altro"];
const SETTORI = ["Diversificato", "Tecnologia", "Finanza", "Salute", "Energia", "Industriale", "Consumi", "Immobiliare", "Altro"];
const pct = (v, d = 2) => `${v >= 0 ? "+" : ""}${percento(v ?? 0, d)}`;

class MarketError extends Error {
  constructor(tipo, messaggio, { suggerimento = "" } = {}) { super(messaggio); this.tipo = tipo; this.suggerimento = suggerimento; }
};
const sharedMarketRequest = async (body) => {
  const { data, error } = await supabase.functions.invoke("market-data", { body });
  if (error) {
    const body = await errorBody(error);
    const messaggio = error.context?.status === 401
      ? "Sessione non valida: esci e accedi di nuovo."
      : body?.error || "Il servizio quotazioni non risponde.";
    throw new MarketError(body?.tipo || "rete", messaggio);
  }
  if (data?.error) throw new MarketError(data.tipo || "rete", data.error, { suggerimento: data.suggerimento || "" });
  return data;
};
const fetchConTimeout = async (url, ms = 9000, opts = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (r.status === 429) throw new MarketError("limite", "Troppe richieste al servizio quotazioni.", { suggerimento: "Attendi qualche minuto prima di aggiornare di nuovo." });
    if (r.status === 401 || r.status === 403) throw new MarketError("chiave", "Accesso al servizio quotazioni negato.", { suggerimento: "Riprova più tardi o contatta il supporto." });
    if (r.status === 404) throw new MarketError("nonTrovato", "Simbolo non trovato.");
    if (!r.ok) throw new MarketError("rete", `Risposta del server: ${r.status}.`);
    return r;
  } catch (e) {
    if (e instanceof MarketError) throw e;
    if (e.name === "AbortError") throw new MarketError("timeout", "Il servizio quotazioni non ha risposto in tempo.");
    throw new MarketError("rete", "Servizio quotazioni non raggiungibile.", { suggerimento: "Riprova più tardi o inserisci il prezzo a mano." });
  } finally { clearTimeout(t); }
};
/** Crypto: nessuna chiave, CORS aperto — funziona sempre. */
class CoinGeckoProvider {
  get id() { return "coingecko"; } get nome() { return "CoinGecko"; }
  supporta(a) { return a.tipo === "Crypto" || !!catalogoDi(a)?.cg; }
  async quote(a) {
    const id = catalogoDi(a)?.cg || a.ticker.toLowerCase();
    const val = (a.valuta || "EUR").toLowerCase();
    const r = await fetchConTimeout(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=${val}&include_24hr_change=true`);
    const j = await r.json();
    const d = j[id];
    if (!d) throw new MarketError("nonTrovato", "Criptovaluta non trovata.");
    return { prezzo: d[val], variazione: d[`${val}_24h_change`] ?? null, valuta: (a.valuta || "EUR"), fonte: this.nome };
  }
  async history(a, giorni = 180) {
    const id = catalogoDi(a)?.cg || a.ticker.toLowerCase();
    const r = await fetchConTimeout(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=${(a.valuta || "eur").toLowerCase()}&days=${giorni}`);
    const j = await r.json();
    return (j.prices || []).map(([ts, p]) => ({ data: new Date(ts).toISOString().slice(0, 10), prezzo: p }));
  }
};
/** In produzione Yahoo viene interrogato dal servizio condiviso. */
class YahooProvider {
  get id() { return "yahoo"; } get nome() { return "Yahoo Finance"; }
  supporta(a) { return supabaseConfigured && a.tipo !== "Crypto"; }
  async quote(a) {
    const sym = simboloYahoo(a);
    return sharedMarketRequest({ provider: "yahoo", action: "quote", symbol: sym });
  }
  async history(a, giorni = 180) {
    const sym = simboloYahoo(a);
    const result = await sharedMarketRequest({ provider: "yahoo", action: "history", symbol: sym, days: giorni });
    // gli importi sono in euro: uno storico in altra valuta non si usa
    return (result.valuta || "EUR") === "EUR" ? result.storico || [] : [];
  }
};
class MarketDataService {
  constructor() {
    this.cache = new Map();
    this.sospesi = new Map();   // provider → istante fino al quale non va interrogato
  }
  /** un provider che ha appena rifiutato non va richiamato per ogni simbolo successivo */
  _sospendi(id, tipo) {
    const durata = tipo === "chiave" ? 60 * 60000 : tipo === "limite" ? 10 * 60000 : 60000;
    this.sospesi.set(id, Date.now() + durata);
  }
  _attivo(p) { const fino = this.sospesi.get(p.id); return !fino || Date.now() > fino; }
  get providers() {
    return [
      new CoinGeckoProvider(),
      new YahooProvider(),
    ];
  }
  /** @returns {Promise<{prezzo:number,variazione:number|null,fonte:string}>} */
  _chiave(a) { return `q:${a.isin || ""}|${(a.ticker || "").toUpperCase()}|${a.mercato || ""}`; }
  async quote(asset, { forza = false } = {}) {
    const key = this._chiave(asset);
    const inCache = this.cache.get(key);
    if (!forza && inCache && Date.now() - inCache.ts < 15 * 60000) return inCache.val;
    const errori = [];
    let sospesiOra = 0;
    for (const p of this.providers) {
      if (!p.supporta(asset)) continue;
      if (!this._attivo(p)) { sospesiOra++; continue; }        // salta chi ha appena rifiutato
      try {
        const val = await p.quote(asset);
        if (val?.prezzo) {
          if ((val.valuta || "EUR") !== "EUR") throw new MarketError("valuta", `Quotazione in ${val.valuta}: sono supportati solo titoli in EUR.`);
          this.cache.set(key, { ts: Date.now(), val }); return val;
        }
      } catch (e) {
        if (e.tipo === "valuta") throw e;
        errori.push(`${p.nome}: ${e.message}`);
        if (e.tipo === "limite" || e.tipo === "chiave") this._sospendi(p.id, e.tipo);
      }
    }
    const dettaglio = errori[0] || (sospesiOra ? "Troppe richieste in poco tempo: riprova tra qualche minuto." : supabaseConfigured ? "Riprova più tardi o inserisci il prezzo manualmente."
      : "Le quotazioni di ETF e azioni sono disponibili con un account.");
    throw new MarketError("nessunProvider", "Nessuna quotazione disponibile.", { suggerimento: dettaglio });
  }
  /** Aggiorna più strumenti, uno alla volta: `{ nuove: { id: quotazione }, falliti }`. */
  async quoteTutte(lista) {
    const nuove = {}, falliti = [];
    for (const a of lista) {
      try {
        const q = await this.quote(a, { forza: true });
        nuove[a.id] = { prezzo: q.prezzo, varGiorno: q.variazione, ts: new Date().toISOString() };
      } catch (e) {
        falliti.push({ nome: a.nome, motivo: e.message, suggerimento: e.suggerimento });
      }
    }
    return { nuove, falliti };
  }
  async history(asset, giorni = 180) {
    /* se la quotazione in cache porta già la serie, non serve un'altra richiesta */
    const inCache = this.cache.get(this._chiave(asset));
    if (inCache?.val?.storico?.length > 1) return inCache.val.storico;
    for (const p of this.providers) {
      if (!p.supporta(asset) || !this._attivo(p)) continue;
      try { const h = await p.history(asset, giorni); if (h?.length) return h; }
      catch (e) { if (e.tipo === "limite" || e.tipo === "chiave") this._sospendi(p.id, e.tipo); }
    }
    return null;
  }
  /** Ricerca: prima il catalogo locale (sempre disponibile), poi eventuali provider online. */
  cerca(q) {
    const s = (q || "").trim().toUpperCase();
    if (s.length < 2) return [];
    return ETF_CATALOG.filter((e) => e.t.includes(s) || e.isin.includes(s) || e.nome.toUpperCase().includes(s) || e.em.toUpperCase().includes(s)).slice(0, 8);
  }
  /** Recupera i tassi di cambio per le valute supportate basandosi su EUR */
  async getExchangeRates() {
    try {
      const r = await fetchConTimeout(
        "https://open.er-api.com/v6/latest/EUR",
        6000
      );
      const j = await r.json();

      if (j && j.rates) {
        return {
          ...DEFAULT_EXCHANGE_RATES,
          ...j.rates,
        };
      }
      return DEFAULT_EXCHANGE_RATES;
    } catch (e) {
      console.warn("Impossibile recuperare i tassi online, uso i tassi standard:", e);
      return DEFAULT_EXCHANGE_RATES;
    }
  }
};

export const marketData = new MarketDataService();
export { ETF_CATALOG, ASSET_TYPES, AREE, SETTORI, pct };