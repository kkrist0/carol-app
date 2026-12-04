import { DEFAULT_EXCHANGE_RATES } from "../config/constants";
import { supabase, supabaseConfigured } from "./supabase";

const ETF_CATALOG = [
  { t: "VWCE", isin: "IE00BK5BQT80", nome: "Vanguard FTSE All-World UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VWCE.MI", s: "vwce.uk" },
  { t: "VFEA", isin: "IE00BK5BR733", nome: "Vanguard FTSE Emerging Markets UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario emergenti", area: "Globale", settore: "Diversificato", y: "VFEA.MI", s: "vfea.uk" },
  { t: "VHVE", isin: "IE00BK5BQV03", nome: "Vanguard FTSE Developed World UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario paesi sviluppati", area: "Globale", settore: "Diversificato", y: "VHVE.MI", s: "vhve.uk" },
  { t: "VWRL", isin: "IE00B3RBWM25", nome: "Vanguard FTSE All-World UCITS ETF Dist", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VWRL.MI", s: "vwrl.uk" },
  { t: "SWDA", isin: "IE00B4L5Y983", nome: "iShares Core MSCI World UCITS ETF USD (Acc)", borsa: "Borsa Italiana", val: "EUR", em: "iShares", cat: "Azionario paesi sviluppati", area: "Globale", settore: "Diversificato", y: "SWDA.MI", s: "swda.uk" },
  { t: "VUSA", isin: "IE00B3XXRP09", nome: "Vanguard S&P 500 UCITS ETF Dist", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario USA", area: "USA", settore: "Diversificato", y: "VUSA.MI", s: "vusa.uk" },
  { t: "EIMI", isin: "IE00BKM4GZ66", nome: "iShares Core MSCI EM IMI UCITS ETF Acc", borsa: "Borsa Italiana", val: "EUR", em: "iShares", cat: "Azionario emergenti", area: "Emergenti", settore: "Diversificato", y: "EIMI.MI", s: "eimi.uk" },
  { t: "VALL", isin: "IE000VAHT5T0", nome: "Vanguard FTSE Global All-Cap UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VALL-ETFP.MI", s: "vall.uk" },
  { t: "XEON", isin: "LU0290358497", nome: "Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C", borsa: "Borsa Italiana", val: "EUR", em: "Xtrackers", cat: "Monetario euro", area: "Europa", settore: "Monetario", y: "XEON.MI", s: "xeon.uk" },
  { t: "VHYL", isin: "IE00B8GKDB10", nome: "Vanguard FTSE All-World High Dividend Yield UCITS ETF", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario dividendi", area: "Globale", settore: "Diversificato", y: "VHYL.MI", s: "vhyl.uk" },
  { t: "BTC", isin: "", nome: "Bitcoin", borsa: "Crypto", val: "EUR", em: "—", cat: "Criptovaluta", area: "Globale", settore: "Crypto", cg: "bitcoin", tipo: "Crypto" },
  { t: "ETH", isin: "", nome: "Ethereum", borsa: "Crypto", val: "EUR", em: "—", cat: "Criptovaluta", area: "Globale", settore: "Crypto", cg: "ethereum", tipo: "Crypto" },
];

const catalogoDi = (a) => ETF_CATALOG.find((e) => e.isin && a.isin && e.isin === a.isin && (!a.mercato || e.borsa === a.mercato)) || ETF_CATALOG.find((e) => e.t === (a.ticker || "").toUpperCase());
const simboloPer = (a, campo) => a[`sym_${campo}`] || catalogoDi(a)?.[campo] || null;
const ASSET_TYPES = ["ETF", "Azione", "Obbligazione", "Fondo", "Crypto", "Altro"];
const AREE = ["Globale", "USA", "Europa", "Emergenti", "Asia", "Italia", "Altro"];
const SETTORI = ["Diversificato", "Tecnologia", "Finanza", "Salute", "Energia", "Industriale", "Consumi", "Immobiliare", "Altro"];
const PALETTE = ["#8B9DF9", "#5EEAD4", "#FBBF24", "#F472B6", "#A78BFA", "#38BDF8", "#86EFAC", "#FB7185", "#FDBA74", "#67E8F9"];
const pct = (v, d = 2) => `${v >= 0 ? "+" : ""}${(v ?? 0).toFixed(d)}%`;

class MarketError extends Error {
  constructor(tipo, messaggio, { suggerimento = "" } = {}) { super(messaggio); this.tipo = tipo; this.suggerimento = suggerimento; }
};
const sharedMarketRequest = async (body) => {
  const { data, error } = await supabase.functions.invoke("market-data", { body });
  if (error) throw new MarketError("rete", error.message || "Servizio quotazioni non disponibile.");
  if (data?.error) throw new MarketError(data.tipo || "rete", data.error, { suggerimento: data.suggerimento || "" });
  return data;
};
const fetchConTimeout = async (url, ms = 9000, opts = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (r.status === 429) throw new MarketError("limite", "Troppe richieste al provider.", { suggerimento: "Attendi qualche minuto prima di aggiornare di nuovo." });
    if (r.status === 401 || r.status === 403) throw new MarketError("chiave", "Accesso al servizio quotazioni negato.", { suggerimento: "Riprova più tardi o contatta il supporto." });
    if (r.status === 404) throw new MarketError("nonTrovato", "Simbolo non trovato su questo provider.");
    if (!r.ok) throw new MarketError("rete", `Risposta del server: ${r.status}.`);
    return r;
  } catch (e) {
    if (e instanceof MarketError) throw e;
    if (e.name === "AbortError") throw new MarketError("timeout", "Il provider non ha risposto in tempo.");
    throw new MarketError("rete", "Provider non raggiungibile dal browser.", { suggerimento: "Molte API finanziarie bloccano le chiamate dirette dal browser (CORS)." });
  } finally { clearTimeout(t); }
};
/** Interfaccia comune a tutti i provider. */
class MarketDataProvider {
  get id() { return "abstract"; } get nome() { return "—"; }
  supporta() { return false; }
  async quote() { throw new MarketError("rete", "non implementato"); }
  async history() { return null; }
};
/** Crypto: nessuna chiave, CORS aperto — funziona sempre. */
class CoinGeckoProvider extends MarketDataProvider {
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
/** In produzione Yahoo e Stooq vengono interrogati dal servizio condiviso. */
class YahooProvider extends MarketDataProvider {
  get id() { return "yahoo"; } get nome() { return "Yahoo Finance"; }
  supporta(a) { return supabaseConfigured && a.tipo !== "Crypto"; }
  async quote(a) {
    const sym = simboloPer(a, "y") || a.ticker;
    return sharedMarketRequest({ provider: "yahoo", action: "quote", symbol: sym });
  }
  async history(a, giorni = 180) {
    const sym = simboloPer(a, "y") || a.ticker;
    const result = await sharedMarketRequest({ provider: "yahoo", action: "history", symbol: sym, days: giorni });
    return result.storico || [];
  }
};
class StooqProvider extends MarketDataProvider {
  get id() { return "stooq"; } get nome() { return "Stooq"; }
  supporta(a) { return supabaseConfigured && !!simboloPer(a, "s"); }
  async quote(a) {
    const sym = simboloPer(a, "s");
    return sharedMarketRequest({ provider: "stooq", action: "quote", symbol: sym, currency: a.valuta });
  }
  async history(a, giorni = 180) {
    const sym = simboloPer(a, "s");
    const result = await sharedMarketRequest({ provider: "stooq", action: "history", symbol: sym, days: giorni });
    return result.storico || [];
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
  get statoProvider() {
    return this.providers.map((p) => ({ id: p.id, nome: p.nome, sospesoFino: this.sospesi.get(p.id) || null }));
  }
  get providers() {
    return [
      new CoinGeckoProvider(),
      new YahooProvider(),
      new StooqProvider(),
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
        if (val?.prezzo) { this.cache.set(key, { ts: Date.now(), val }); return val; }
      } catch (e) {
        errori.push(`${p.nome}: ${e.message}`);
        if (e.tipo === "limite" || e.tipo === "chiave") this._sospendi(p.id, e.tipo);
      }
    }
    const dettaglio = errori[0] || (sospesiOra ? "Tutti i provider disponibili sono momentaneamente in pausa per aver superato il limite." : "Riprova più tardi o inserisci il prezzo manualmente.");
    throw new MarketError("nessunProvider", "Nessun provider ha risposto.", { suggerimento: dettaglio });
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
export { ETF_CATALOG, ASSET_TYPES, AREE, SETTORI, PALETTE, pct };