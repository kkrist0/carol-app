import assert from "node:assert/strict";
import { test } from "node:test";
import { axisNumber, eur, moveGroup, parseNumber, pct, renameSubcategory, wordStartRegex } from "./helpers.js";

test("la ricerca trova l'inizio di parola anche con lettere accentate", () => {
  assert.ok(wordStartRegex("è").test("È domenica"));
  assert.ok(wordStartRegex("caff").test("Bar · Caffè"));
  assert.ok(!wordStartRegex("s").test("perciòs"));
  assert.ok(!wordStartRegex("omenica").test("domenica"));
  assert.ok(wordStartRegex("(a+").test("x (a+b)"));
});

test("un importo non va a capo tra numero e simbolo, e le migliaia hanno sempre il separatore", () => {
  assert.equal(eur(3380, "EUR"), "3.380,00\u00a0€");
  assert.equal(eur(5, "USD", { USD: 1 }), "$\u00a05,00");
  assert.equal(eur(-400.8, "EUR"), "−400,80\u00a0€");
  assert.deepEqual([0, 950, -1500, 25250, 2e6].map(axisNumber), ["0", "950", "−1,5k", "25,25k", "2 M"]);
  // un grafico piatto ha tacche a un euro l'una dall'altra: non devono uscire tutte uguali
  assert.deepEqual([1899, 1900, 1901].map(axisNumber), ["1,899k", "1,9k", "1,901k"]);
});

test("le percentuali sono scritte all'italiana", () => {
  assert.equal(pct(9.481, 2), "9,48%");
  assert.equal(pct(2.8), "2,8%");
});

test("trascinando una categoria cambia solo il gruppo di partenza", () => {
  assert.deepEqual(moveGroup(["Wants"], "Wants", "Needs"), ["Needs"]);
  assert.deepEqual(moveGroup(["Wants", "Entrate"], "Wants", "Needs"), ["Needs", "Entrate"]);
  assert.deepEqual(moveGroup(["Wants", "Needs"], "Wants", "Needs"), ["Needs"]);
  assert.deepEqual(moveGroup(["Needs"], "Needs", "Needs"), ["Needs"]);
});

test("rinominare o togliere una sottocategoria aggiorna movimenti, ricorrenti e budget", () => {
  const data = {
    categories: [{ id: "c", sottocategorie: ["Luce", "Gas"] }, { id: "altra", sottocategorie: ["Luce"] }],
    transactions: [{ id: "1", categoria: "c", sottocategoria: "Luce" }, { id: "2", categoria: "altra", sottocategoria: "Luce" }],
    recurringPayments: [{ id: "r", categoria: "c", sottocategoria: "Luce" }],
    budgets: { "c::Luce": 50, "altra::Luce": 9 },
  };

  renameSubcategory(data, "c", "Luce", "Elettricità");
  assert.deepEqual(data.categories[0].sottocategorie, ["Elettricità", "Gas"]);
  assert.deepEqual(data.transactions.map((t) => t.sottocategoria), ["Elettricità", "Luce"]);
  assert.equal(data.recurringPayments[0].sottocategoria, "Elettricità");
  assert.deepEqual(data.budgets, { "c::Elettricità": 50, "altra::Luce": 9 });

  renameSubcategory(data, "c", "Elettricità");
  assert.deepEqual(data.categories[0].sottocategorie, ["Gas"]);
  assert.equal(data.transactions[0].sottocategoria, "");
  assert.deepEqual(data.budgets, { "altra::Luce": 9 });
});

test("gli importi scritti all'italiana non perdono le migliaia", () => {
  assert.deepEqual(["1.500", "1.500,50", "12.345", "-20,5", "1500.5", "€ 0"].map(parseNumber), [1500, 1500.5, 12345, -20.5, 1500.5, 0]);
  assert.deepEqual(["", "abc", "1,2,3", "1500,"].map(parseNumber), [null, null, null, null]);
});
