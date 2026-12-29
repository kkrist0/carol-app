import { ACCOUNT_ICON_BY_TYPE, CATEGORY_GROUPS } from "../config/constants.js";
import { cents } from "./finance.js";
import { getCategoryGroups } from "./helpers.js";

/**
 * Completa le collezioni mancanti, toglie i campi ritirati e ripara i riferimenti.
 * Passa da qui ogni caricamento, lettura e unione.
 * Le riparazioni creano oggetti nuovi: lo stato unito condivide i record con la copia del server,
 * e modificarli sul posto nasconderebbe la differenza da inviare.
 */
export function normalize(d) {
  if (!d.trash) d.trash = [];
  if (!d.settings) d.settings = { theme: "dark", onboarded: false };
  delete d.groups;
  (d.categories || []).forEach((c, i) => {
    if (c.ordine == null) c.ordine = i;
    if (!c.sottocategorie) c.sottocategorie = [];
  });
  (d.accounts || []).forEach((a) => {
    if (!a.icona) a.icona = ACCOUNT_ICON_BY_TYPE[a.tipo] || "💼";
  });
  if (!d.budgets) d.budgets = {};
  if (!d.goals) d.goals = [];
  if (!d.recurringPayments) d.recurringPayments = [];
  if (!d.credits) d.credits = [];
  if (!Array.isArray(d.contacts)) d.contacts = [];
  if (!d.trips) d.trips = [];
  delete d.tripExpenses;
  if (!d.wishlist) d.wishlist = [];
  delete d.accountTypes;
  d.trips.forEach((trip) => delete trip.syncFinanza);

  if (!d.jobs) d.jobs = [];
  if (!d.payslips) d.payslips = [];
  d.payslips.forEach((payslip) => {
    if (payslip.cedolino?.tipo === "drive" || payslip.cedolino?.driveFileId) {
      payslip.cedolino = null;
    }
  });
  if (!d.tfrEntries) d.tfrEntries = [];
  delete d.documenti;
  if (!d.salaryEvents) d.salaryEvents = [];
  if (!d.assets) d.assets = [];
  if (!d.trades) d.trades = [];
  if (!d.quotes) d.quotes = {};
  if (!d.portfolioSnapshots) d.portfolioSnapshots = [];

  // oggi restano sul dispositivo (mese e periodo visti) o non esistono più
  d.settings = { ...d.settings };
  delete d.settings.drive;
  delete d.settings.market;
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
  // la valuta sta nello strumento: nella quotazione il database non la salva
  d.quotes = Object.fromEntries(Object.entries(d.quotes).filter(([id]) => assets.has(id)).map(([id, quote]) => {
    const copia = { ...quote };
    delete copia.valuta;
    return [id, copia];
  }));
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
