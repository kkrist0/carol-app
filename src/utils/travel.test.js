/* global process */
import test from "node:test";
import assert from "node:assert/strict";
import { convertTripExpenses, ensureTravelCategory, monthKey, todayISO } from "./helpers.js";

test("creates an empty travel category only when none exists", () => {
  const data = { categories: [], groups: ["Needs", "Wants"] };
  const category = ensureTravelCategory(data);

  assert.equal(category.nome, "Viaggi");
  assert.deepEqual(category.sottocategorie, []);
  assert.equal(category.gruppo, "Wants");
  assert.equal(data.categories.length, 1);
});

test("reuses the user's travel category and its configured subcategories", () => {
  const configured = { id: "travel", nome: "Viaggi", sottocategorie: ["Trekking"] };
  const data = { categories: [configured] };

  assert.equal(ensureTravelCategory(data), configured);
  assert.deepEqual(data.categories, [configured]);
});

test("turns old trip expenses into movements without account, skipping linked ones", () => {
  const data = convertTripExpenses({
    categories: [],
    trips: [{ id: "trip", nome: "Elba" }],
    transactions: [{ id: "tx", tripId: "trip", tripExpenseId: "linked" }],
    tripExpenses: [
      { id: "linked", tripId: "trip", importo: 5 },
      { id: "old", tripId: "trip", importo: 90, categoria: "auto", conto: "bank", data: "2025-07-20" },
    ],
  });

  assert.equal(data.tripExpenses, undefined);
  assert.equal(data.transactions.length, 2);
  assert.equal(data.transactions[1].conto, "");
  assert.equal(data.transactions[1].note, "Elba: Auto");
});

test("uses the local calendar day, not the UTC one", () => {
  const zone = process.env.TZ;
  try {
    process.env.TZ = "Europe/Rome";
    assert.equal(todayISO(new Date("2026-11-30T23:30:00Z")), "2026-12-01");
    process.env.TZ = "America/New_York";
    assert.equal(monthKey("2026-12-01"), "2026-12");
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});
