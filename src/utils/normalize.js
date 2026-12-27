import { ACCOUNT_ICON_BY_TYPE } from "../config/constants.js";
import { getCategoryGroups } from "./helpers.js";

/** Completa le collezioni mancanti e toglie i campi ritirati. Passa da qui ogni caricamento, lettura e unione. */
export function normalize(d) {
  if (!d.trash) d.trash = [];
  if (!d.settings) d.settings = { theme: "dark", onboarded: false };
  if (!d.groups || !d.groups.length)
    d.groups = [
      ...new Set((d.categories || []).flatMap((c) => getCategoryGroups(c))),
    ];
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
  delete d.settings.drive;
  delete d.settings.market;
  return d;
}
