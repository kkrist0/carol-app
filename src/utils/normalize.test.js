import assert from "node:assert/strict";
import { test } from "node:test";
import { diffAppStates, mergeAppStates } from "../services/stateSync.js";
import { daBackup, normalize } from "./normalize.js";

const state = (extra) => ({ transactions: [], trips: [], assets: [], contacts: [], ...extra });

test("un viaggio eliminato altrove non lascia la spesa orfana, e la correzione viene inviata", () => {
  const base = state({ trips: [{ id: "t" }] });
  const local = state({ trips: [{ id: "t" }], transactions: [{ id: "x", data: "2026-01-01", tripId: "t" }] });
  const remote = state({ settings: { theme: "dark" } });

  const merged = normalize({ ...mergeAppStates(base, local, remote).state });

  assert.equal(merged.transactions[0].tripId, undefined);
  assert.equal(local.transactions[0].tripId, "t", "il record di partenza non va toccato");
  assert.deepEqual(diffAppStates(remote, merged).upserts.transactions.map((t) => t.id), ["x"]);
});

test("riferimenti a titoli e contatti mancanti", () => {
  const credits = [{ id: "c", contattoId: "via" }];
  const out = normalize(state({ trades: [{ id: "o", assetId: "via" }], quotes: { via: { prezzo: 1 } }, credits }));
  assert.deepEqual(out.trades, []);
  assert.deepEqual(out.quotes, {});
  assert.equal(out.credits[0].contattoId, null);
  assert.equal(credits[0].contattoId, "via");
});

test("la valuta nella quotazione, che il database non salva, si toglie senza toccare l'originale", () => {
  const quote = { prezzo: 1, valuta: "EUR", fonte: "manuale" };
  const out = normalize(state({ assets: [{ id: "a" }], quotes: { a: quote } }));
  assert.deepEqual(out.quotes.a, { prezzo: 1 });
  assert.equal(quote.valuta, "EUR");
});

test("i movimenti tornano in ordine di data, dal più recente", () => {
  const out = normalize(state({ transactions: [{ id: "a", data: "2026-01-01" }, { id: "b", data: "2026-12-27" }] }));
  assert.deepEqual(out.transactions.map((t) => t.id), ["b", "a"]);
});

test("le buste generate senza trattenute le ricavano dal netto", () => {
  const rec = { id: "1", auto: true, lordo: 2500, netto: 1800.5, trattenute: 0 };
  const manuale = { id: "2", auto: false, lordo: 2500, netto: 1800, trattenute: 0 };
  const out = normalize(state({ payslips: [rec, manuale] }));
  assert.equal(out.payslips[0].trattenute, 699.5);
  assert.equal(out.payslips[1].trattenute, 0);
  assert.equal(rec.trattenute, 0);
});

test("impostazioni ritirate e portfolioSnapshots", () => {
  const settings = { theme: "dark", lastDashboardMonth: "2026-01", lastReportPeriod: { mode: "mese" } };
  const out = normalize(state({ settings }));
  assert.deepEqual(out.settings, { theme: "dark" });
  assert.deepEqual(out.portfolioSnapshots, []);
  assert.equal(settings.lastDashboardMonth, "2026-01");
});

test("i gruppi sono fissi: quelli inventati spariscono e la categoria non resta nascosta", () => {
  const categories = [
    { id: "a", gruppo: "Auto" },
    { id: "b", gruppo: "Needs|Famiglia" },
    { id: "c", gruppo: "Needs|Wants" },
  ];
  const out = normalize(state({ categories, groups: ["Needs", "Auto"] }));
  assert.deepEqual(out.categories.map((c) => c.gruppo), ["Wants", "Needs", "Needs|Wants"]);
  assert.equal(out.groups, undefined);
  assert.equal(categories[0].gruppo, "Auto", "il record di partenza non va toccato");
});

test("i desideri di prima dei tipi sono luoghi, senza toccare l'originale", () => {
  const wishlist = [{ id: "a", nome: "Lisbona" }, { id: "b", tipo: "libro" }];
  const out = normalize(state({ wishlist }));
  assert.deepEqual(out.wishlist.map((w) => w.tipo), ["luogo", "libro"]);
  assert.equal(wishlist[0].tipo, undefined);
});

test("un backup rovinato viene rifiutato, uno vecchio si completa", () => {
  const tx = { id: "x", data: "2026-01-01" };
  for (const rotto of [null, {}, { transactions: {} }, { transactions: [null] }, { transactions: [{ id: "x" }] }, { transactions: [tx], accounts: {} }, { transactions: [tx], trips: [null] }, { transactions: [tx], budgets: [] }]) {
    assert.throws(() => daBackup(rotto), JSON.stringify(rotto));
  }
  const vecchio = daBackup({ transactions: [tx], accounts: null, trips: [{ id: "t", nome: "Elba" }], tripExpenses: [{ id: "s", tripId: "t", importo: 5, data: "2026-02-01" }] });
  assert.deepEqual(vecchio.accounts, []);
  assert.deepEqual(vecchio.transactions.map((t) => t.id), ["s", "x"]);
});
