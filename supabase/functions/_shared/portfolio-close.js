import { catalogoDi, simboloYahoo } from "./etf-catalog.js";

/** Il mese appena finito (AAAA-MM). */
export const meseChiuso = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);

/** Simbolo da cercare online, o `null` se lo strumento ha solo prezzi inseriti a mano. */
export function simboloChiusura(a) {
  const voce = catalogoDi(a);
  if (voce?.cg) return `${voce.t}-EUR`;
  const simbolo = a.tipo === "Crypto" ? "" : simboloYahoo(a) || "";
  return /^[A-Za-z0-9.^=_-]{1,32}$/.test(simbolo) ? simbolo : null;
}

const posizioni = ({ assets, trades }, mese) => assets.map((a) => ({
  ...a,
  qta: trades.filter((t) => t.assetId === a.id && t.data?.slice(0, 7) <= mese)
    .reduce((s, t) => s + (t.tipo === "acquisto" ? t.quantita : t.tipo === "vendita" ? -t.quantita : 0), 0),
})).filter((p) => p.qta > 1e-7);

const ultimoPrezzo = (storico, mese) => (storico || []).filter((p) => p.data.slice(0, 7) === mese)
  .sort((a, b) => a.data.localeCompare(b.data)).at(-1)?.prezzo;

export const simboliDaChiudere = (stati, mese) => [...new Set(stati.flatMap((s) => posizioni(s, mese).map(simboloChiusura)).filter(Boolean))];

/**
 * Valore del portafoglio a fine mese, o `null` se non si può dire per intero: un totale parziale sarebbe sbagliato.
 * `storici`: simbolo → chiusure; `null` se il servizio non ha risposto, e allora si riprova il giorno dopo.
 */
export function valoreFineMese(stato, mese, storici) {
  let valore = 0;
  for (const p of posizioni(stato, mese)) {
    const storico = storici.get(simboloChiusura(p));
    if (storico === null) return null;
    const prezzo = ultimoPrezzo(storico, mese) ?? ultimoPrezzo(stato.quotes?.[p.id]?.storico, mese);
    if (!(prezzo > 0)) return null;
    valore += p.qta * prezzo;
  }
  return valore ? Math.round(valore * 100) / 100 : null;
}
