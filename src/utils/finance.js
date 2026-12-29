import { metodiEntrata, metodiSpesa } from "../config/constants.js";
import { getCategoryGroups, getTxGroup, todayISO, wordStartRegex } from "./helpers.js";
/** Arrotonda al centesimo: 0,8 - (0,7 + 0,1) non deve lasciare un residuo. */
export const cents = (value) => Math.round(value * 100) / 100;

/** Un investimento esce dal conto ma non è una spesa: ha la sua voce ovunque. */
export const isInvestment = (t, catById) => t.tipo === "spesa" && getTxGroup(t, catById) === "Investimenti";
export const isExpense = (t, catById) => t.tipo === "spesa" && getTxGroup(t, catById) !== "Investimenti";

/**
 * Nuova categoria per più movimenti insieme: solo quelli del suo stesso verso, i trasferimenti mai.
 * Cambia `list` sul posto e restituisce com'erano quelli toccati, per annullare.
 */
export function recategorize(list, ids, category) {
  const groups = getCategoryGroups(category);
  const tipo = groups.includes("Entrate") ? "entrata" : "spesa";
  const prima = [];
  for (const t of list) {
    if (!ids.has(t.id) || t.tipo !== tipo) continue;
    prima.push({ ...t });
    t.categoria = category.id;
    t.sottocategoria = "";
    if (!groups.includes(t.gruppo)) t.gruppo = groups[0] || "";
  }
  return prima;
}

/** Totali di un gruppo di movimenti: i trasferimenti non sono né spese né entrate. */
export function totals(list, catById) {
  let spese = 0, investito = 0, entrate = 0;
  for (const t of list) {
    if (isInvestment(t, catById)) investito += t.importo;
    else if (t.tipo === "spesa") spese += t.importo;
    else if (t.tipo === "entrata") entrate += t.importo;
  }
  return { spese: cents(spese), investito: cents(investito), entrate: cents(entrate), saldo: cents(entrate - spese - investito) };
}

/** Movimenti per anno e mese, dal più recente; dentro il mese restano nell'ordine ricevuto. */
export function groupByYear(txs, catById) {
  const months = new Map();
  for (const t of txs) {
    const mk = t.data.slice(0, 7);
    if (!months.has(mk)) months.set(mk, []);
    months.get(mk).push(t);
  }
  const years = new Map();
  for (const mk of [...months.keys()].sort().reverse()) {
    const year = Number(mk.slice(0, 4));
    if (!years.has(year)) years.set(year, []);
    years.get(year).push({ mk, list: months.get(mk), ...totals(months.get(mk), catById) });
  }
  return [...years].map(([year, list]) => {
    const all = list.flatMap((m) => m.list);
    return { year, months: list, count: all.length, ...totals(all, catById) };
  });
}

/** Quantità, costo medio e risultato di un titolo a partire dalle sue operazioni. */
export function positionOf(trades) {
  const ops = [...trades].sort((x, y) => x.data.localeCompare(y.data));
  let qta = 0, costo = 0, realizzato = 0, dividendi = 0, commissioni = 0;
  for (const t of ops) {
    commissioni += t.commissioni || 0;
    if (t.tipo === "acquisto") {
      costo += t.quantita * t.prezzo + (t.commissioni || 0);
      qta += t.quantita;
    } else if (t.tipo === "vendita") {
      const medio = qta ? costo / qta : 0;
      realizzato += t.quantita * (t.prezzo - medio) - (t.commissioni || 0);
      costo -= medio * t.quantita;
      qta -= t.quantita;
    } else if (t.tipo === "dividendo") {
      dividendi += t.quantita * t.prezzo;
    }
  }
  return { ops, qta, costo, medio: qta ? costo / qta : 0, realizzato, dividendi, commissioni };
}

/** Scadenza successiva. `day` è il giorno scelto in origine: dopo un mese corto si torna lì. */
export function nextOccurrence(date, frequency, day) {
  const next = new Date(`${date}T12:00:00`);
  if (frequency === "weekly" || frequency === "every28Days") {
    next.setDate(next.getDate() + (frequency === "weekly" ? 7 : 28));
  } else {
    const months = frequency === "quarterly" ? 3 : frequency === "yearly" ? 12 : 1;
    const wanted = day || next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + months);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(wanted, lastDay));
  }
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

/** La ricerca dei movimenti: parole all'inizio, oppure importo ("1540,5") o data ("04/12/2026"). */
export function matchesQuery(t, testo, query) {
  if (wordStartRegex(query).test(testo)) return true;
  const q = query.trim().replace(/\s*€$/, "");
  if (/^\d{1,2}\/\d{1,2}/.test(q)) {
    const [anno, mese, giorno] = t.data.split("-");
    return `${giorno}/${mese}/${anno}`.startsWith(q.split("/").map((p, i) => (i < 2 ? p.padStart(2, "0") : p)).join("/"));
  }
  if (!/^\d[\d.]*(,\d*)?$/.test(q)) return false;
  return t.importo.toFixed(2).replace(".", ",").startsWith(q.replace(/\./g, ""));
}

/** Pagamenti attivi scaduti o in arrivo entro `giorni`, dal più vecchio. */
export function upcomingPayments(payments, today, giorni = 30) {
  const [year, month, day] = today.split("-").map(Number);
  const limite = todayISO(new Date(year, month - 1, day + giorni));
  return payments
    .filter((p) => p.attivo && p.prossimaData && p.prossimaData <= limite)
    .sort((a, b) => a.prossimaData.localeCompare(b.prossimaData));
}

/** "domani", "tra 4 giorni", "scaduto da 2 giorni"; vuoto se manca più di un mese. */
export function dueLabel(date, today) {
  const giorni = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
  if (giorni < -1) return `scaduto da ${-giorni} giorni`;
  if (giorni === -1) return "scaduto ieri";
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  return giorni <= 30 ? `tra ${giorni} giorni` : "";
}

/** Movimenti del cestino che si possono eliminare: senza quello collegato un credito aperto non si rimborsa più. */
export function purgeableIds(transactions, credits = []) {
  const held = new Set(credits.filter((c) => c.riscosso < c.importo).map((c) => c.movimentoId));
  return new Set(transactions.filter((t) => t.deletedAt && !held.has(t.id)).map((t) => t.id));
}

/** Elimina solo ciò che è ancora nel cestino: un movimento ripristinato nel frattempo resta. */
export const withoutPurged = (transactions, ids) => transactions.filter((t) => !(t.deletedAt && ids.has(t.id)));

/** Giorno da cui un movimento conta nei saldi: la sua data, o prima se segnato "conta già". */
export const countsFrom = (t) => (t.contaDal && t.contaDal < t.data ? t.contaDal : t.data);

/** `contaDal` da salvare: serve solo se anticipa la data del movimento. */
export const keptContaDal = (t) => (t.contaDal && t.contaDal < t.data ? t.contaDal : undefined);

/** Effetto di un movimento sulla somma dei conti in `balances`: un conto che non esiste non conta. */
export function netDelta(t, balances) {
  const has = (id) => Object.hasOwn(balances, id);
  if (t.tipo === "entrata") return has(t.conto) ? t.importo : 0;
  if (t.tipo === "spesa") return has(t.conto) ? -t.importo : 0;
  if (t.tipo === "trasferimento") return (has(t.contoDest) ? t.importo : 0) - (has(t.conto) ? t.importo : 0);
  return 0;
}

/** Saldo di ogni conto esistente alla data `iso`. */
export function balancesAt(accounts, txs, iso) {
  const b = Object.fromEntries(accounts.map((a) => [a.id, a.saldoIniziale]));
  const move = (id, amount) => { if (Object.hasOwn(b, id)) b[id] += amount; };
  for (const t of txs) {
    if (countsFrom(t) > iso) continue;
    move(t.conto, t.tipo === "entrata" ? t.importo : -t.importo);
    if (t.tipo === "trasferimento") move(t.contoDest, t.importo);
  }
  return b;
}

export const netWorthAt = (accounts, txs, iso) =>
  Object.values(balancesAt(accounts, txs, iso)).reduce((s, v) => s + v, 0);

/** Elimina un viaggio: le sue spese vanno nel cestino, senza più il legame col viaggio. */
export function trashTrip(data, tripId, now = new Date().toISOString()) {
  data.trips = data.trips.filter((trip) => trip.id !== tripId);
  for (const t of data.transactions) {
    if (t.tripId !== tripId) continue;
    delete t.tripId;
    t.deletedAt ||= now;
  }
}

/** Spesa su cui si può scalare un rimborso: nel cestino resta valida solo se azzerata dai rimborsi stessi. */
export const usableExpense = (t) => t?.tipo === "spesa" && (!t.deletedAt || !t.importo);

/** Scrive le quotazioni appena scaricate (`{ assetId: quotazione }`) e il punto di oggi nello storico. */
export function applyQuotes(d, nuove, oggi) {
  if (!d.quotes) d.quotes = {};
  for (const [id, quote] of Object.entries(nuove)) {
    const storico = (d.quotes[id]?.storico || []).filter((p) => p.data !== oggi);
    d.quotes[id] = { ...d.quotes[id], ...quote, storico: [...storico, { data: oggi, prezzo: quote.prezzo }].slice(-400) };
  }
  return d;
}

/** Capitale ancora investito: il costo delle quote rimaste, non quanto incassato dalle vendite. */
export function investedCost(trades) {
  // niente Object.groupBy: manca su Node 20 e sugli iPhone non aggiornati
  return [...new Set(trades.map((t) => t.assetId))]
    .reduce((sum, id) => sum + positionOf(trades.filter((t) => t.assetId === id)).costo, 0);
}

/** MTD: si misura dalla chiusura del mese prima; nei primi giorni il grafico mostra comunque una settimana. */
export const mtdWindow = (todayIso) => {
  const [year, month, day] = todayIso.split("-").map(Number);
  return { days: Math.max(day, 6), chiusura: todayISO(new Date(year, month - 1, 0)) };
};

/** Posizioni con la quotazione assente o più vecchia di 15 minuti: ogni richiesta finisce anche sul cloud. */
export const staleQuotes = (posizioni, now = Date.now()) => posizioni.filter((p) => !(now - Date.parse(p.aggiornato) < 15 * 60000));

/** Giorno della quotazione più vecchia, se non è di oggi: da mostrare accanto ai valori. */
export function oldPricesDate(posizioni, today) {
  const [primo] = posizioni.filter((p) => p.aggiornato).map((p) => todayISO(new Date(p.aggiornato))).sort();
  return primo && primo < today ? primo : "";
}

/**
 * Proposte per un movimento nuovo: dall'ultimo con la stessa descrizione, altrimenti dalle abitudini.
 * `conto` è quello scelto a mano, se c'è. `history` va dal più recente.
 */
export function suggestTx(history, accounts, { tipo, note = "", conto }) {
  const usabili = history.filter((t) => !t.deletedAt && t.tipo === tipo && t.metodo !== "Investimento" && accounts.some((a) => a.id === t.conto));
  const testo = note.trim().toLowerCase();
  const simile = testo.length < 3 ? null
    : usabili.find((t) => t.note?.toLowerCase() === testo) || usabili.find((t) => t.note?.toLowerCase().startsWith(testo));
  const sulConto = conto || simile?.conto || usabili[0]?.conto || accounts[0]?.id || "";
  const ultimo = simile?.conto === sulConto ? simile : usabili.find((t) => t.conto === sulConto);
  const contanti = accounts.find((a) => a.id === sulConto)?.tipo === "Contanti";
  return {
    conto: sulConto,
    metodo: ultimo?.metodo || (contanti ? "Contanti" : (tipo === "entrata" ? metodiEntrata : metodiSpesa)[0]),
    categoria: simile?.categoria || "",
    sottocategoria: simile?.sottocategoria || "",
    gruppo: simile?.gruppo || "",
  };
}
