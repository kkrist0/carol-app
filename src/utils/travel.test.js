/* global process */
import test from "node:test";
import assert from "node:assert/strict";
import { convertTripExpenses, descrizioneDiViaggio, ensureTravelCategory, monthKey, notaDiViaggio, rinominaNoteViaggio, todayISO, primoNetto } from "./helpers.js";

test("creates an empty travel category only when none exists", () => {
  const data = { categories: [] };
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

test("la nota di una spesa di viaggio si legge e si riscrive uguale, anche se il viaggio cambia nome", () => {
  for (const d of ["Cena", "", "Parigi: museo"]) assert.equal(descrizioneDiViaggio("Parigi", notaDiViaggio("Parigi", d)), d);
  assert.equal(descrizioneDiViaggio("Parigi", undefined), "");
  const txs = [
    { tripId: "t", note: "Parigi" }, { tripId: "t", note: "Parigi: Cena" }, { tripId: "t", note: "Parigino" },
    { tripId: "t" }, { tripId: "altro", note: "Parigi: Cena" },
  ];
  rinominaNoteViaggio(txs, { id: "t", nome: "Parigi" }, "Parigi 2026");
  assert.deepEqual(txs.map((t) => t.note), ["Parigi 2026", "Parigi 2026: Cena", "Parigino", undefined, "Parigi: Cena"]);
});

test("un pareggio non è un primato", () => {
  assert.deepEqual(primoNetto({ IT: 1, GR: 3, FR: 2 }), ["GR", 3]);
  assert.equal(primoNetto({ IT: 2, GR: 2, FR: 1 }), null);
  assert.deepEqual(primoNetto({ IT: 1 }), ["IT", 1]);
  assert.equal(primoNetto({}), null);
});
