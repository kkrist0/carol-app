import test from "node:test";
import assert from "node:assert/strict";
import { cents, nextOccurrence, positionOf } from "./finance.js";
import { toCsv } from "./helpers.js";
import { previousClose } from "../../supabase/functions/_shared/previous-close.js";

test("keeps the average cost after a partial sale", () => {
  const position = positionOf([
    { tipo: "vendita", data: "2026-03-01", quantita: 1, prezzo: 150, commissioni: 1 },
    { tipo: "acquisto", data: "2026-01-01", quantita: 2, prezzo: 100, commissioni: 2 },
  ]);

  assert.equal(position.qta, 1);
  assert.equal(position.medio, 101);
  assert.equal(position.realizzato, 48);
});

test("closes a credit repaid in two parts", () => {
  const received = cents(cents(0 + 0.7) + 0.1);
  assert.equal(cents(0.8 - received), 0);
});

test("goes back to the 31st after a shorter month", () => {
  const february = nextOccurrence("2026-01-31", "monthly", 31);
  assert.equal(february, "2026-02-28");
  assert.equal(nextOccurrence(february, "monthly", 31), "2026-03-31");
  assert.equal(nextOccurrence("2026-12-25", "weekly", 25), "2027-01-01");
});

test("compares the price with the last close before the trading day", () => {
  const history = [{ data: "2026-06-01", prezzo: 90 }, { data: "2026-12-23", prezzo: 99 }, { data: "2026-12-24", prezzo: 100 }];
  assert.equal(previousClose(history, "2026-12-24"), 99);
  assert.equal(previousClose(history.slice(2), "2026-12-24"), null);
});

test("quotes CSV fields that would break columns or rows", () => {
  assert.equal(toCsv([["a", 1, null], ["x;y", 'il "bar"', "due\nrighe"]]), 'a;1;\n"x;y";"il ""bar""";"due\nrighe"');
});
