import assert from "node:assert/strict";
import { test } from "node:test";
import { lordoTotale, nettoTotale } from "../utils/contratti.js";
import { colonne, confrontoAnnuo } from "./useCarriera.js";

test("la crescita confronta solo i mesi presenti in entrambi gli anni", () => {
  const busta = (mese, lordo) => ({ mese, lordo });
  const payslips = [busta("2025-01", 1000), busta("2025-02", 1000), busta("2025-12", 5000), busta("2026-01", 1100), busta("2026-02", 1100), busta("2026-03", 1100)];
  const out = confrontoAnnuo(payslips, 2026);
  assert.equal(out.mesi, 2);
  assert.equal(out.precedente, 2000);
  assert.equal(Math.round(out.crescita), 10);
  assert.equal(confrontoAnnuo(payslips, 2025), null);
});

test("lordo, netto e tasse tornano tra loro, anche quando le trattenute superano lo stipendio", () => {
  const mese = { lordo: 2000, bonus: 300, straordinari: 100, rimborsi: 50, tredicesima: 1500, quattordicesima: 0, trattenute: 600 };
  assert.equal(lordoTotale(mese), 2400, "tredicesima e rimborsi sono netti: fuori dal lordo");
  assert.equal(nettoTotale(mese), 3350);
  assert.deepEqual(colonne(mese), { netto: 1500, extra: 1850, tasse: 600 }, "le trattenute non toccano la tredicesima, già netta");

  const chiusura = { lordo: 700, bonus: 0, straordinari: 0, rimborsi: 0, tredicesima: 1300, quattordicesima: 0, trattenute: 900 };
  assert.deepEqual(colonne(chiusura), { netto: 385, extra: 715, tasse: 900 }, "nessuna colonna sotto zero");
  for (const b of [mese, chiusura]) {
    const c = colonne(b);
    assert.equal(c.netto + c.extra, nettoTotale(b));
    assert.equal(c.netto + c.extra + c.tasse, lordoTotale(b) + b.tredicesima + b.rimborsi);
  }
  assert.deepEqual(colonne(null), { netto: 0, extra: 0, tasse: 0 });
});
