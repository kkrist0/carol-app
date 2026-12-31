import { metodiEntrata, metodiSpesa } from "../config/constants.js";
import { addMonthsMk, getCategoryGroups, getTxGroup, labelMkShort, monthKey, parseBudgetKey, todayISO, uid, wordStartRegex } from "./helpers.js";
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

/** Quanto è stato speso di ogni budget con i movimenti del mese, e in tutto. */
export function budgetStatus(budgets, monthTxs) {
  const righe = Object.entries(budgets || {}).map(([key, limite]) => {
    const { categoryId, subcategory } = parseBudgetKey(key);
    const speso = monthTxs
      .filter((t) => t.tipo === "spesa" && t.categoria === categoryId && (!subcategory || t.sottocategoria === subcategory))
      .reduce((sum, t) => sum + t.importo, 0);
    return { key, categoryId, subcategory, limite: Number(limite) || 0, speso: cents(speso) };
  });
  // una sottocategoria con il budget della categoria intera è già contata lì
  const intere = new Set(righe.filter((r) => !r.subcategory).map((r) => r.categoryId));
  const contate = righe.filter((r) => !r.subcategory || !intere.has(r.categoryId));
  const somma = (campo) => cents(contate.reduce((sum, r) => sum + r[campo], 0));
  return { righe, totale: somma("limite"), speso: somma("speso") };
}

/** Spesa media al giorno: il mese in corso conta fino a oggi, gli altri per intero. */
export function dailyAverage(spese, mk, today) {
  const [year, month] = mk.split("-").map(Number);
  return spese / (mk === monthKey(today) ? Number(today.slice(8, 10)) : new Date(year, month, 0).getDate());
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
  for (let i = 0; i < ops.length; i++) {
    // venduto più di quanto c'era: l'acquisto dello stesso giorno è stato inserito dopo, ma viene prima
    while (ops[i].tipo === "vendita" && ops[i].quantita > qta + 1e-9) {
      const dopo = ops.findIndex((o, k) => k > i && o.data === ops[i].data && o.tipo === "acquisto");
      if (dopo < 0) break;
      ops.splice(i, 0, ops.splice(dopo, 1)[0]);
    }
    const t = ops[i];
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

/** Quote che si possono vendere in una data: quelle possedute quel giorno e non vendute dopo. */
export function quoteVendibili(trades, data) {
  const giorni = [data, ...trades.map((t) => t.data).filter((d) => d > data)];
  return Math.max(0, Math.min(...giorni.map((g) => positionOf(trades.filter((t) => t.data <= g)).qta)));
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

/** Pagamenti attivi scaduti o in arrivo entro `giorni`, dal più vecchio; `volte` dice quante scadenze cadono nel periodo. */
export function upcomingPayments(payments, today, giorni = 30) {
  const [year, month, day] = today.split("-").map(Number);
  const limite = todayISO(new Date(year, month - 1, day + giorni));
  return payments
    .filter((p) => p.attivo && p.prossimaData && p.prossimaData <= limite)
    .map((p) => {
      let volte = 0;
      for (let data = p.prossimaData; data <= limite && volte < (p.rateRimanenti ?? Infinity); data = nextOccurrence(data, p.frequenza, p.giorno)) volte += 1;
      return { ...p, volte };
    })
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

/** L'opposto di trashTrip: `prima` sono i dati di prima dell'eliminazione. Rimette il viaggio e le spese com'erano. */
export function restoreTrip(data, tripId, prima) {
  data.trips.push(structuredClone(prima.trips.find((trip) => trip.id === tripId)));
  const spese = new Map(prima.transactions.filter((t) => t.tripId === tripId).map((t) => [t.id, t]));
  for (const t of data.transactions) {
    const vecchia = spese.get(t.id);
    if (!vecchia) continue;
    t.tripId = tripId;
    if (!vecchia.deletedAt) delete t.deletedAt;
  }
}

/** Spesa su cui si può scalare un rimborso: nel cestino resta valida solo se azzerata dai rimborsi stessi. */
export const usableExpense = (t) => t?.tipo === "spesa" && (!t.deletedAt || !t.importo);

/** Scrive le quotazioni appena scaricate (`{ assetId: quotazione }`) e il punto di oggi nello storico. */
export function applyQuotes(d, nuove, oggi) {
  if (!d.quotes) d.quotes = {};
  for (const [id, quote] of Object.entries(nuove)) {
    // eliminato mentre il prezzo si scaricava: una quotazione senza strumento blocca la sincronizzazione
    if (!d.assets?.some((a) => a.id === id)) continue;
    const storico = (d.quotes[id]?.storico || []).filter((p) => p.data !== oggi);
    d.quotes[id] = { ...d.quotes[id], ...quote, storico: [...storico, { data: oggi, prezzo: quote.prezzo }].slice(-400) };
  }
  return d;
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

/** Conti da proporre nei menu: un conto archiviato resta solo dove è già scritto. */
export const activeAccounts = (accounts, keep) => accounts.filter((a) => !a.archiviato || a.id === keep);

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

/** L'etichetta "Da prendere" sulla spesa segue il residuo dei crediti collegati. */
export function refreshCreditTag(data, movementId) {
  const movement = data.transactions.find((t) => t.id === movementId);
  if (!movement) return;
  const outstanding = data.credits
    .filter((credit) => credit.movimentoId === movementId)
    .reduce((sum, credit) => sum + Math.max(0, credit.importo - credit.riscosso), 0);
  movement.tags = (movement.tags || []).filter((tag) => !tag.startsWith("Da prendere "));
  if (outstanding > 0) movement.tags.push(`Da prendere ${outstanding.toLocaleString("it-IT", { maximumFractionDigits: 2 })} euro`);
}

/** I crediti collegati a una spesa non possono superarla: al centesimo, 0,38 × 3 non supera 1,14. */
export const creditsExceed = (amounts, expense) => cents(amounts.reduce((sum, v) => sum + v, 0)) > cents(expense);

/** Conti su cui ci si può far rimborsare: aperti, con IBAN o di contanti. */
export const repaymentAccounts = (accounts) => activeAccounts(accounts).filter((a) => a.tipo === "Contanti" || a.iban?.trim());

/** Dove di solito arriva un rimborso: il conto chiesto sul credito, altrimenti quello della spesa, altrimenti il primo. */
export function repaymentAccount(d, credit) {
  const aperti = activeAccounts(d.accounts);
  const spesa = d.transactions.find((t) => t.id === credit.movimentoId);
  return [credit.contoRimborso, spesa?.conto].find((id) => aperti.some((a) => a.id === id)) || aperti[0]?.id || "";
}

/**
 * Registra un rimborso. Un credito collegato scala la sua spesa; se i soldi arrivano su un altro `conto` li sposta un
 * trasferimento, e l'eccedenza diventa un'entrata. Gli altri crediti diventano un'entrata su `conto`.
 * I movimenti nuovi prendono `id` (ed `extraId` l'eccedenza), per poterli annullare.
 */
export function collectCredit(d, creditId, { importo, data, conto, id = uid(), extraId = uid() }) {
  const credit = d.credits.find((entry) => entry.id === creditId);
  if (!credit) return;
  const amount = cents(Number(importo));
  credit.riscosso = cents(credit.riscosso + amount);
  const entrata = (fields) => d.transactions.unshift({ id, tipo: "entrata", data, metodo: "Bonifico", ...fields });
  const nota = `Rimborso da ${credit.persona}${credit.descrizione ? `: ${credit.descrizione}` : ""}`;
  if (!credit.movimentoId) {
    entrata({ creditoId: credit.id, importo: amount, categoria: null, conto, note: nota, tags: ["credito"] });
  } else {
    const expense = d.transactions.find((t) => t.id === credit.movimentoId);
    const applied = Math.min(amount, expense?.importo || 0);
    if (applied > 0) {
      expense.importo = Math.max(0, cents(expense.importo - applied));
      if (expense.importo === 0) expense.deletedAt = new Date().toISOString();
      if (conto && conto !== expense.conto) {
        d.transactions.unshift({ id, creditoId: credit.id, tipo: "trasferimento", importo: applied, data, conto: expense.conto, contoDest: conto, categoria: null, sottocategoria: "", metodo: "Trasferimento", note: nota, tags: [] });
      }
    }
    refreshCreditTag(d, credit.movimentoId);
    const extra = cents(amount - applied);
    if (extra > 0) {
      let category = d.categories.find((c) => c.nome.trim().toLocaleLowerCase("it-IT") === "arrotondamento credito");
      if (!category) {
        const ordine = Math.max(-1, ...d.categories.map((c) => c.ordine ?? -1)) + 1;
        category = { id: uid(), nome: "Arrotondamento Credito", gruppo: "Entrate", colore: "#34D399", sottocategorie: [], ordine };
        d.categories.push(category);
      }
      const aperti = activeAccounts(d.accounts);
      const suo = [conto, expense?.conto].find((c) => aperti.some((a) => a.id === c)) || aperti[0]?.id || "";
      // legata al credito: riaprendolo si sa quanto era andato sulla spesa
      entrata({ id: extraId, creditoId: credit.id, importo: extra, categoria: category.id, conto: suo, note: `Arrotondamento Credito · ${credit.persona}`, tags: [] });
    }
  }
  d.transactions.sort((a, b) => b.data.localeCompare(a.data));
}

/** Annulla rimborsi appena registrati: crediti e spese tornano quelli di `prima`, i movimenti `ids` spariscono. */
export function undoCollections(d, { credits, expenses }, ids) {
  const restanti = d.transactions.filter((t) => !ids.includes(t.id)).map((t) => expenses.find((e) => e.id === t.id) || t);
  // quelli eliminati nel frattempo tornano
  const tolti = expenses.filter((e) => !d.transactions.some((t) => t.id === e.id));
  d.transactions = [...restanti, ...tolti].sort((a, b) => b.data.localeCompare(a.data));
  d.credits = [...d.credits.map((c) => credits.find((p) => p.id === c.id) || c), ...credits.filter((p) => !d.credits.some((c) => c.id === p.id))];
}

/** Riapre un credito collegato: la spesa riprende quanto scalato; eccedenza e trasferimenti vanno nel cestino. */
export function reopenCredit(d, creditId, now = new Date().toISOString()) {
  const credit = d.credits.find((c) => c.id === creditId);
  const expense = credit && d.transactions.find((t) => t.id === credit.movimentoId);
  if (!usableExpense(expense)) return;
  const legati = d.transactions.filter((t) => t.creditoId === credit.id && !t.deletedAt);
  // i trasferimenti spostano soldi già scalati dalla spesa: eccedenza sono solo le entrate
  const scalato = cents(credit.riscosso - legati.filter((t) => t.tipo === "entrata").reduce((sum, t) => sum + t.importo, 0));
  expense.importo = cents(expense.importo + scalato);
  if (expense.importo > 0) delete expense.deletedAt;
  for (const t of legati) t.deletedAt = now;
  credit.riscosso = 0;
  refreshCreditTag(d, expense.id);
}

/** Elimina un credito. Con `conRimborsi` annulla anche quanto registrato: spesa ripristinata, movimenti nel cestino. */
export function removeCredit(d, creditId, conRimborsi, now = new Date().toISOString()) {
  const credit = d.credits.find((c) => c.id === creditId);
  if (!credit) return;
  if (conRimborsi) reopenCredit(d, creditId, now);
  // un trasferimento già nel cestino ha restituito l'importo alla spesa: ripristinato senza credito conterebbe due volte
  d.transactions = d.transactions.filter((t) => !(t.creditoId === creditId && t.tipo === "trasferimento" && t.deletedAt));
  // non collegati, o con la spesa non più disponibile: restano solo i movimenti da togliere
  if (conRimborsi) for (const t of d.transactions) if (t.creditoId === creditId && !t.deletedAt) t.deletedAt = now;
  d.credits = d.credits.filter((c) => c.id !== creditId);
  if (credit.movimentoId) refreshCreditTag(d, credit.movimentoId);
}

/** Il movimento di un rimborso tiene allineato il suo credito: eliminarlo lo riapre, ripristinarlo lo richiude. */
export function followCredit(d, prima, dopo) {
  const id = prima?.creditoId || dopo?.creditoId;
  const credit = id && d.credits.find((c) => c.id === id);
  if (!credit) return;
  const vale = (t) => (t && !t.deletedAt && t.creditoId === id ? t.importo : 0);
  const delta = vale(dopo) - vale(prima);
  if (!delta) return;
  credit.riscosso = Math.max(0, cents(credit.riscosso + delta));
  // un trasferimento è la parte già scalata dalla spesa: la spesa si muove al contrario
  if (![prima, dopo].some((t) => t?.tipo === "trasferimento")) return;
  const expense = d.transactions.find((t) => t.id === credit.movimentoId);
  if (!expense) return;
  // shortcut: un trasferimento aumentato oltre la spesa la ferma a zero; se capita, va bloccato nel modulo
  expense.importo = Math.max(0, cents(expense.importo - delta));
  if (expense.importo > 0) delete expense.deletedAt;
  else expense.deletedAt ||= new Date().toISOString();
  refreshCreditTag(d, expense.id);
}

/** Categoria dei movimenti di investimento: quella che c'è, altrimenti "ETF". */
function investmentCategoryId(d) {
  if (!d.categories) d.categories = [];
  let cat = d.categories.find((c) => c.id === "etf" || (c.nome || "").toLowerCase() === "etf" || getCategoryGroups(c).includes("Investimenti"));
  if (!cat) {
    cat = { id: "etf", nome: "ETF", gruppo: "Investimenti", colore: "#A78BFA", sottocategorie: [], ordine: d.categories.length };
    d.categories.push(cat);
  } else if (!getCategoryGroups(cat).includes("Investimenti")) {
    cat.gruppo = [cat.gruppo, "Investimenti"].filter(Boolean).join("|");
  }
  return cat.id;
}

/** Aggiunge un'operazione e il movimento collegato sul conto scelto: uscita per un acquisto, entrata per vendita e dividendo. */
export function addTradeIn(d, input, conto, nome = "strumento") {
  // copia: React può rieseguire la funzione, che non deve modificare l'oggetto esterno
  const t = { ...input };
  if (!d.trades) d.trades = [];
  d.trades.push(t);
  if (!conto) return;
  const isBuy = t.tipo === "acquisto";
  const importo = cents(t.quantita * t.prezzo + (isBuy ? 1 : -1) * (t.commissioni || 0));
  // commissioni che si mangiano il dividendo: non entra niente
  if (t.tipo === "dividendo" && importo <= 0) return;
  const tx = {
    id: uid(), tipo: isBuy ? "spesa" : "entrata", data: t.data, conto, categoria: investmentCategoryId(d), importo,
    metodo: "Investimento", note: `${{ acquisto: "Acquisto", vendita: "Vendita", dividendo: "Dividendo" }[t.tipo]} ${nome}`, tags: ["investimento"],
  };
  if (!d.transactions) d.transactions = [];
  d.transactions.unshift(tx);
  d.transactions.sort((a, b) => b.data.localeCompare(a.data));
  t.linkedTxId = tx.id;
}

/**
 * Capitale investito e valore di mercato mese per mese, fino a `meseOggi`.
 * Nei mesi passati, senza il prezzo del mese uno strumento vale quanto è costato (`stima: true`), non zero.
 * Il mese in corso segue il totale del portafoglio, che senza prezzo non lo conta.
 */
export function portfolioTimeline(trades, priceByMonth, snapshotByMonth, meseOggi) {
  const tutte = [...trades].sort((a, b) => a.data.localeCompare(b.data));
  const timeline = [];
  if (!tutte.length) return timeline;
  let i = 0;
  for (let mk = monthKey(tutte[0].data); mk <= meseOggi && timeline.length < 180; mk = addMonthsMk(mk, 1)) {
    while (i < tutte.length && monthKey(tutte[i].data) <= mk) i++;
    const finora = tutte.slice(0, i);
    let investito = 0, valore = 0, stima = false;
    for (const id of new Set(finora.map((t) => t.assetId))) {
      const { qta, costo } = positionOf(finora.filter((t) => t.assetId === id));
      investito += costo;
      if (qta <= 0) continue;
      const prezzo = priceByMonth[id]?.[mk];
      if (prezzo != null) valore += qta * prezzo;
      else if (mk < meseOggi) {
        valore += costo;
        stima = true;
      }
    }
    const manuale = snapshotByMonth[mk]?.valore;
    timeline.push({
      mese: mk, label: labelMkShort(mk), Investito: Math.round(investito),
      Valore: Math.round(manuale ?? valore), stima: manuale == null && stima,
    });
  }
  return timeline;
}

/** Divide una spesa: chi ha un importo scritto a mano lo tiene, il resto va in parti uguali e i centesimi avanzati ai primi. */
export function calculateAmountSplit(total, people) {
  const totalCents = Math.round((Number(total) || 0) * 100);
  const amounts = people.map((person) => person.manualAmount ? Math.round((Number(person.importo) || 0) * 100) : 0);
  const automaticIndexes = people.reduce((indexes, person, index) => {
    if (!person.manualAmount) indexes.push(index);
    return indexes;
  }, []);
  const manualTotal = amounts.reduce((sum, amount) => sum + amount, 0);
  const remainingCents = totalCents - manualTotal;
  if (automaticIndexes.length && remainingCents >= 0) {
    const baseCents = Math.floor(remainingCents / automaticIndexes.length);
    const extraCents = remainingCents % automaticIndexes.length;
    automaticIndexes.forEach((index, order) => {
      amounts[index] = baseCents + (order < extraCents ? 1 : 0);
    });
  }
  return {
    amounts: amounts.map((amount) => amount / 100),
    automaticCount: automaticIndexes.length,
    unallocatedCents: totalCents - amounts.reduce((sum, amount) => sum + amount, 0),
    remainingCents,
  };
}

/** Patrimonio in liquidi giorno per giorno negli ultimi `days` giorni, al massimo una quarantina di punti. */
export function wealthSeries(accounts, txs, days, endIso, today = todayISO()) {
  const known = balancesAt(accounts, [], endIso);
  const events = txs
    .map((t) => ({ d: countsFrom(t), delta: netDelta(t, known) }))
    .filter((event) => event.d <= today)
    .sort((a, b) => a.d.localeCompare(b.d));
  let run = accounts.reduce((s, a) => s + a.saldoIniziale, 0);
  let next = 0;
  const out = [];
  for (let i = days; i >= 0; i--) {
    const d = new Date(`${endIso}T12:00:00`);
    d.setDate(d.getDate() - i);
    const iso = todayISO(d);
    while (next < events.length && events[next].d <= iso) run += events[next++].delta;
    out.push({ iso, valore: Math.round(run) });
  }
  return out.filter((_, i) => days <= 40 || i % Math.ceil(days / 40) === 0 || i === out.length - 1);
}
