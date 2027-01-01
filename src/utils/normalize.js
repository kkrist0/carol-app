import { CATEGORY_GROUPS, DATA_VERSION, freshData } from "../config/constants.js";
import { cents } from "./finance.js";
import { convertTripExpenses, getCategoryGroups } from "./helpers.js";

/**
 * Completa le collezioni mancanti, toglie i campi ritirati e ripara i riferimenti.
 * Passa da qui ogni caricamento, lettura e unione.
 * Le riparazioni creano oggetti nuovi: lo stato unito condivide i record con la copia del server,
 * e modificarli sul posto nasconderebbe la differenza da inviare.
 */
export function normalize(d) {
  if (!d.settings) d.settings = { theme: "dark" };
  delete d.groups;
  delete d.trash;
  delete d.salaryEvents;
  delete d._ratesUpdated;
  (d.categories || []).forEach((c, i) => {
    if (c.ordine == null) c.ordine = i;
    if (!c.sottocategorie) c.sottocategorie = [];
  });
  if (!d.budgets) d.budgets = {};
  if (!d.goals) d.goals = [];
  if (!d.recurringPayments) d.recurringPayments = [];
  if (!d.credits) d.credits = [];
  if (!Array.isArray(d.contacts)) d.contacts = [];
  if (!d.trips) d.trips = [];
  delete d.tripExpenses;
  // prima dei tipi c'erano solo luoghi
  d.wishlist = (d.wishlist || []).map((w) => (w.tipo ? w : { ...w, tipo: "luogo" }));
  delete d.accountTypes;
  d.trips.forEach((trip) => delete trip.syncFinanza);

  // l'interruttore "TFR in azienda" è diventato la data di adesione al fondo pensione
  d.jobs = (d.jobs || []).map(({ tfrInAzienda, ...j }) => (tfrInAzienda === false && !j.fondoDal ? { ...j, fondoDal: j.assunzione || "" } : j));
  if (!d.payslips) d.payslips = [];
  if (!d.tfrEntries) d.tfrEntries = [];
  delete d.documenti;
  if (!d.assets) d.assets = [];
  if (!d.trades) d.trades = [];
  if (!d.quotes) d.quotes = {};
  if (!d.portfolioSnapshots) d.portfolioSnapshots = [];

  // oggi restano sul dispositivo (mese e periodo visti) o non esistono più
  d.settings = { ...d.settings };
  delete d.settings.drive;
  delete d.settings.market;
  delete d.settings.onboarded;
  delete d.settings.lastDashboardMonth;
  delete d.settings.lastReportPeriod;

  // buste generate senza trattenute: il netto scritto allora è giusto, le trattenute si ricavano
  d.payslips = d.payslips.map((p) => (
    p.auto && !p.trattenute && p.netto > 0 && p.lordo > p.netto
      ? { ...p, trattenute: cents(p.lordo - p.netto) }
      : p
  ));

  // riferimenti a record eliminati altrove: il database rifiuterebbe l'intero invio
  const trips = new Set(d.trips.map((trip) => trip.id));
  const assets = new Set(d.assets.map((asset) => asset.id));
  const contacts = new Set(d.contacts.map((contact) => contact.id));
  d.trades = d.trades.filter((trade) => assets.has(trade.assetId));
  // la valuta sta nello strumento e la fonte non si rilegge: il database non le salva
  d.quotes = Object.fromEntries(Object.entries(d.quotes).filter(([id]) => assets.has(id)).map(([id, quote]) => {
    const copia = { ...quote };
    delete copia.valuta;
    delete copia.fonte;
    return [id, copia];
  }));
  const accounts = new Set((d.accounts || []).map((account) => account.id));
  d.goals = d.goals.map((goal) => (goal.conto && !accounts.has(goal.conto) ? { ...goal, conto: null } : goal));
  d.credits = d.credits.map((credit) => (
    credit.contattoId && !contacts.has(credit.contattoId) ? { ...credit, contattoId: null } : credit
  ));
  // backup o dati locali con gruppi inventati: la categoria sparirebbe dalla pagina
  if (d.categories) {
    d.categories = d.categories.map((c) => {
      const groups = getCategoryGroups(c);
      const known = groups.filter((g) => CATEGORY_GROUPS.includes(g));
      return known.length && known.length === groups.length ? c : { ...c, gruppo: known.join("|") || "Wants" };
    });
  }
  if (d.transactions) {
    d.transactions = d.transactions.map((t) => {
      if (!t.tripId || trips.has(t.tripId)) return t;
      const copy = { ...t };
      delete copy.tripId;
      return copy;
    });
    // l'unione accoda i record arrivati dall'altra parte: l'ordine è per data, dal più recente
    d.transactions.sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
  }
  return d;
}

const eOggetto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Dati letti da un backup, anche vecchio: completa i campi e converte le spese di viaggio. Se il file è rovinato lancia un errore. */
export function daBackup(raw) {
  const vuoti = freshData();
  const pieni = Object.fromEntries(Object.entries(raw).filter(([, v]) => v != null));
  const valido = Array.isArray(pieni.transactions)
    && pieni.transactions.every((t) => typeof t?.data === "string")
    && Object.entries(vuoti).every(([k, vuoto]) => {
      if (!(k in pieni)) return true;
      if (Array.isArray(vuoto)) return Array.isArray(pieni[k]) && pieni[k].every(eOggetto);
      return !eOggetto(vuoto) || eOggetto(pieni[k]);
    });
  if (!valido) throw new Error("backup non valido");
  return normalize(convertTripExpenses({ ...vuoti, ...pieni, version: DATA_VERSION }));
}
