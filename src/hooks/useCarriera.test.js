import assert from "node:assert/strict";
import { test } from "node:test";
import { lordoTotale, nettoTotale } from "../utils/contratti.js";
import { colonne, confrontoAnnuo, unisci } from "./useCarriera.js";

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

test("tredicesima scritta al lordo: entra nel lordo e paga la sua parte di trattenute", () => {
  const lorda = { lordo: 2000, bonus: 0, straordinari: 0, rimborsi: 0, tredicesima: 2000, quattordicesima: 0, trattenute: 1000, mensilitaLorde: true };
  assert.equal(lordoTotale(lorda), 4000);
  assert.equal(nettoTotale(lorda), 3000);
  assert.deepEqual(colonne(lorda), { netto: 1500, extra: 1500, tasse: 1000 });

  const netta = { lordo: 2000, tredicesima: 1400, trattenute: 500 };
  const anno = unisci([lorda, netta, { lordo: 2000, trattenute: 500 }]);
  assert.equal(lordoTotale(anno), 8000, "la tredicesima netta resta fuori dal lordo anche se un'altra è lorda");
  assert.equal(nettoTotale(anno), 7400);
  assert.equal(anno.mensilitaNette, 2900, "1.500 della lorda e 1.400 della netta");
  assert.equal(nettoTotale(anno) - anno.mensilitaNette, 4500, "tre stipendi da 1.500");
  assert.equal(unisci([]), null);
});
