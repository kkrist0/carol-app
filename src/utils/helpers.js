import { DEFAULT_EXCHANGE_RATES, SUPPORTED_CURRENCIES, YEAR_MIN } from "../config/constants.js";

// "AAAA-MM-GG" è una data locale: new Date() la leggerebbe come mezzanotte UTC
const toDate = (d) => (typeof d === "string" && d.length === 10 ? new Date(`${d}T00:00`) : new Date(d));
export const fmtDate = (d) => toDate(d).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
export const monthKey = (d) => { const x = toDate(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
export const mkOf = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`;
export const parseMk = (mk) => ({ y: +mk.slice(0, 4), m: +mk.slice(5, 7) - 1 });
export const addMonthsMk = (mk, n) => { const { y, m } = parseMk(mk); const d = new Date(y, m + n, 1); return mkOf(d.getFullYear(), d.getMonth()); };
export const endOfMonthIso = (mk) => { const { y, m } = parseMk(mk); return `${y}-${String(m + 1).padStart(2, "0")}-${String(new Date(y, m + 1, 0).getDate()).padStart(2, "0")}`; };
export const labelMk = (mk) => { const { y, m } = parseMk(mk); const s = new Date(y, m, 1).toLocaleDateString("it-IT", { month: "long", year: "numeric" }); return s.charAt(0).toUpperCase() + s.slice(1); };
export const labelMkShort = (mk) => { const { y, m } = parseMk(mk); return new Date(y, m, 1).toLocaleDateString("it-IT", { month: "short", year: "2-digit" }); };
/** Date sull'asse di un grafico: sotto i sei mesi giorno e mese, oltre mese e anno. */
export const axisDate = (first, last) => {
  const lungo = Date.parse(last) - Date.parse(first) > 183 * 86400000;
  return (iso) => (lungo ? labelMkShort(monthKey(iso)) : toDate(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "short" }));
};
/** Primo anno dei selettori: quello del movimento più vecchio. Prima del 1970 è un refuso. */
export const firstYear = (txs) => txs.reduce((min, t) => {
  const year = Number(String(t.data).slice(0, 4));
  return year >= 1970 && year < min ? year : min;
}, YEAR_MIN);
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const todayISO = (d = new Date()) => `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
/** Importo scritto a mano: "1.234" vale milleduecentotrentaquattro, "1,234" uno virgola. null se non si legge. */
export const parseNumber = (text) => {
  let v = String(text ?? "").replace(/€|eur|\s|'/gi, "");
  const segno = v.startsWith("-") ? -1 : 1;
  if (segno < 0) v = v.slice(1);
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(,\d{3})+\.\d+$/.test(v) || /^[1-9]\d{0,2}(,\d{3}){2,}$/.test(v)) v = v.replace(/,/g, "");
  else if (/^\d+,\d+$/.test(v)) v = v.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(v) ? segno * Number(v) : null;
};
export const s = (v) => (v == null ? "" : String(v));
const splitGroups = (v) => (v == null ? [] : String(v).split(/[|,]/).map((g) => g.trim()).filter(Boolean));
export const getCategoryGroups = (cat) => (cat ? splitGroups(cat.gruppo) : []);
/** Gruppi di una categoria trascinata da `from` a `to`: cambia solo quello di partenza. */
export const moveGroup = (groups, from, to) => [...new Set(groups.includes(from) ? groups.map((g) => (g === from ? to : g)) : [...groups, to])];
/**
 * Trascinamento in Categorie: scendendo nel suo gruppo va dopo quella su cui si lascia, altrimenti prima.
 * `targetId` nullo = in fondo.
 */
export function moveCategory(d, id, fromGroup, targetId, targetGroup) {
  if (id === targetId) return d;
  const ordered = [...d.categories].sort((a, b) => a.ordine - b.ordine);
  const from = ordered.findIndex((c) => c.id === id);
  if (from < 0) return d;
  const [moved] = ordered.splice(from, 1);
  moved.gruppo = moveGroup(getCategoryGroups(moved), fromGroup, targetGroup).join("|");
  const idx = ordered.findIndex((c) => c.id === targetId);
  const dopo = fromGroup === targetGroup && idx >= from ? 1 : 0;
  ordered.splice(idx < 0 ? ordered.length : idx + dopo, 0, moved);
  ordered.forEach((c, i) => { c.ordine = i; });
  return d;
}
/** Nome da mostrare: un rimborso senza categoria non è un movimento dimenticato. */
export const categoryName = (t, cat) => cat?.nome || (t.tipo === "entrata" && t.tags?.includes("credito") ? "Rimborso" : "Senza categoria");
export const getTxGroup = (tx, catById) => (tx?.gruppo || (tx?.categoria ? getCategoryGroups(catById?.[tx.categoria])[0] : "") || "");
export function ensureTravelCategory(data) {
  let category = data.categories.find((item) => item.nome.trim().toLowerCase() === "viaggi");
  if (!category) {
    category = {
      id: uid(),
      nome: "Viaggi",
      gruppo: "Wants",
      colore: "#FDBA74",
      sottocategorie: [],
      ordine: Math.max(-1, ...data.categories.map((item) => item.ordine ?? -1)) + 1,
    };
    data.categories.push(category);
  }
  if (!Array.isArray(category.sottocategorie)) category.sottocategorie = [];
  return category;
}
/** La nota di una spesa di viaggio è "Viaggio: descrizione", o il solo nome del viaggio. */
export const notaDiViaggio = (nome, descrizione) => (descrizione ? `${nome}: ${descrizione}` : nome);
export const descrizioneDiViaggio = (nome, nota) => {
  if (!nota || nota === nome) return "";
  return nota.startsWith(`${nome}: `) ? nota.slice(nome.length + 2) : nota;
};
/** Il viaggio cambia nome: lo seguono solo le note che iniziano con quello vecchio. */
export function rinominaNoteViaggio(transactions, { id, nome }, nuovo) {
  for (const t of transactions) {
    if (t.tripId === id && (t.note === nome || t.note?.startsWith(`${nome}: `))) t.note = notaDiViaggio(nuovo, descrizioneDiViaggio(nome, t.note));
  }
}
/** Spese di viaggio dei vecchi backup: restano senza conto, perché allora non toccavano i saldi. */
export function convertTripExpenses(data) {
  const expenses = data.tripExpenses || [];
  delete data.tripExpenses;
  const linked = new Map(data.transactions.filter((t) => t.tripExpenseId).map((t) => [t.tripExpenseId, t]));
  for (const expense of expenses) {
    const trip = (data.trips || []).find((item) => item.id === expense.tripId);
    const movement = linked.get(expense.id);
    if (movement) {
      if (expense.ricevuta && !movement.ricevuta) movement.ricevuta = expense.ricevuta;
    } else if (trip && !data.transactions.some((t) => t.id === expense.id)) {
      const name = String(expense.categoria || "altro");
      const sub = name.charAt(0).toUpperCase() + name.slice(1);
      data.transactions.push({
        id: expense.id, tipo: "spesa", importo: expense.importo, data: expense.data,
        categoria: ensureTravelCategory(data).id, sottocategoria: sub, conto: "",
        metodo: expense.metodo, note: `${trip.nome}: ${expense.descrizione || sub}`,
        ricevuta: expense.ricevuta || "", tags: ["viaggio"], tripId: trip.id,
      });
    }
  }
  return data;
}
/** CSV per Excel italiano: separatore ";", virgolette solo dove servono. */
export const toCsv = (rows) => rows
  .map((row) => row.map((value) => {
    // Excel leggerebbe "- caffè" o "=..." come formula; i numeri negativi restano numeri
    const text = s(value).replace(/^(?!-?\d+(,\d+)?$)(?=[=+\-@])/, " ");
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(";"))
  .join("\n");
export const budgetKey = (categoryId, subcategory = "") => subcategory ? `${categoryId}::${subcategory}` : categoryId;
export const parseBudgetKey = (key) => { const [categoryId, ...parts] = String(key).split("::"); return { categoryId, subcategory: parts.join("::") }; };

/** Rinomina una sottocategoria ovunque è scritta; senza `dopo` la toglie. */
export function renameSubcategory(data, categoryId, prima, dopo = "") {
  const category = data.categories.find((c) => c.id === categoryId);
  if (category) category.sottocategorie = category.sottocategorie.map((s) => (s === prima ? dopo : s)).filter(Boolean);
  for (const record of [...data.transactions, ...(data.recurringPayments || [])]) {
    if (record.categoria === categoryId && record.sottocategoria === prima) record.sottocategoria = dopo;
  }
  const key = budgetKey(categoryId, prima);
  if (data.budgets?.[key] === undefined) return;
  if (dopo) data.budgets[budgetKey(categoryId, dopo)] = data.budgets[key];
  delete data.budgets[key];
}
export const annoCorr = String(new Date().getFullYear());
export const dayCount = (a, b) => { if (!a || !b) return 0; const d = Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 86400000) + 1; return d > 0 ? d : 0; };
export const tripStatus = (t) => { const o = todayISO(); return t.partenza > o ? "futuro" : t.ritorno < o ? "passato" : "corso"; };
export const daysTo = (d) => Math.ceil((new Date(d + "T00:00") - new Date(todayISO() + "T00:00")) / 86400000);

export function applyTheme(theme = 'dark') {
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.add('light-theme');
    root.classList.remove('dark-theme');
  } else {
    root.classList.add('dark-theme');
    root.classList.remove('light-theme');
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#e3e5e7' : '#1e1e21');
};

export let CURRENT_CURRENCY = "EUR";
export let EXCHANGE_RATES = DEFAULT_EXCHANGE_RATES;

export function setGlobalCurrency(currency = "EUR", rates = DEFAULT_EXCHANGE_RATES) {
  CURRENT_CURRENCY = currency;
  if (rates && typeof rates === "object") {
    EXCHANGE_RATES = { ...DEFAULT_EXCHANGE_RATES, ...rates };
  }
}

/** Tacche degli assi: "950", "1,5k", "2 M", nella valuta scelta. */
export function axisNumber(val) {
  const n = val * (EXCHANGE_RATES[CURRENT_CURRENCY] ?? 1);
  const abs = Math.abs(n);
  const [divisore, sigla] = abs >= 1e6 ? [1e6, " M"] : abs >= 1000 ? [1000, "k"] : [1, ""];
  const testo = (abs / divisore).toLocaleString("it-IT", { maximumFractionDigits: divisore === 1 ? 0 : 3 });
  return `${n < 0 ? "−" : ""}${testo}${sigla}`;
}

export function eur(val, currency, rates) {
  if (val == null || isNaN(val)) val = 0;

  const activeCurrency = currency || CURRENT_CURRENCY;
  const activeRates = (rates && Object.keys(rates).length > 0) ? rates : EXCHANGE_RATES;

  const currInfo =
    SUPPORTED_CURRENCIES.find((c) => c.code === activeCurrency) ||
    SUPPORTED_CURRENCIES[0];

  const rate = activeRates[activeCurrency] ?? 1;
  const convertedVal = val * rate;

  const formatted = new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  }).format(convertedVal).replace("-", "−");

  // spazio non separabile: il simbolo non va a capo da solo
  if (activeCurrency === "USD" || activeCurrency === "GBP") {
    return `${currInfo.symbol}\u00a0${formatted}`;
  }
  return `${formatted}\u00a0${currInfo.symbol}`;
}

export const pct = (value, digits = 1) =>
  `${Number(value).toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;

/** Elimina una categoria insieme ai suoi budget, anche quelli delle sottocategorie. */
export function dropCategory(data, categoryId) {
  data.categories = data.categories.filter((category) => category.id !== categoryId);
  for (const key of Object.keys(data.budgets || {})) {
    if (parseBudgetKey(key).categoryId === categoryId) delete data.budgets[key];
  }
}

/** Cerca `query` all'inizio di una parola: `\b` non riconosce le lettere accentate. */
export const wordStartRegex = (query) => new RegExp(`(^|[^\\p{L}\\p{N}])${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu");
/** Testo da inserire in una stringa HTML. */
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** "1 movimento", "3 movimenti". */
export const quanti = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
/** «a giugno», ma «ad aprile» e «ad agosto». */
export const conA = (testo) => `${/^a/i.test(testo) ? "ad" : "a"} ${testo}`;

/** La voce con il numero più alto di `{ chiave: numero }`, o null se nessuna stacca le altre: un pareggio non è un primato. */
export function primoNetto(conteggi) {
  const [primo, secondo] = Object.entries(conteggi).sort((a, b) => b[1] - a[1]);
  return primo && primo[1] !== secondo?.[1] ? primo : null;
}
