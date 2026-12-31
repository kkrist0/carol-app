import assert from "node:assert/strict";
import { test } from "node:test";
import { confrontoAnnuo, contrattiRecenti, contrattoInCorso, contrattoDelMese, mesiDaGenerare } from "./useCarriera.js";

test("la crescita confronta solo i mesi presenti in entrambi gli anni", () => {
  const busta = (mese, lordo) => ({ mese, lordo });
  const payslips = [busta("2025-01", 1000), busta("2025-02", 1000), busta("2025-12", 5000), busta("2026-01", 1100), busta("2026-02", 1100), busta("2026-03", 1100)];
  const out = confrontoAnnuo(payslips, 2026);
  assert.equal(out.mesi, 2);
  assert.equal(out.precedente, 2000);
  assert.equal(Math.round(out.crescita), 10);
  assert.equal(confrontoAnnuo(payslips, 2025), null);
});

const primo = { id: "primo", assunzione: "2024-10-01", fine: "2025-10-06" };
const secondo = { id: "secondo", assunzione: "2025-10-07", fine: "2026-09-15" };
const terzo = { id: "terzo", assunzione: "2026-09-16", fine: "" };

test("i contratti vanno dal più recente al più vecchio", () => {
  const jobs = [secondo, primo, terzo];
  assert.deepEqual(contrattiRecenti(jobs).map((j) => j.id), ["terzo", "secondo", "primo"]);
  assert.deepEqual(jobs.map((j) => j.id), ["secondo", "primo", "terzo"], "l'elenco salvato non cambia");
});

test("in corso è un solo contratto: il più recente tra quelli iniziati e non scaduti", () => {
  const senzaFine = [{ ...primo, fine: "" }, { ...secondo, fine: "" }];
  assert.equal(contrattoInCorso(senzaFine, "2026-12-28").id, "secondo");
  assert.equal(contrattoInCorso([primo, secondo], "2026-09-15").id, "secondo", "l'ultimo giorno vale ancora");
  assert.equal(contrattoInCorso([primo, secondo], "2026-09-16"), null);
  assert.equal(contrattoInCorso([secondo, terzo], "2026-09-01").id, "secondo", "non ancora iniziato");
});

test("la busta paga prende il contratto del suo mese, altrimenti quello in corso", () => {
  const jobs = [primo, secondo, terzo];
  assert.equal(contrattoDelMese(jobs, "2025-03", "2026-12-28").id, "primo");
  assert.equal(contrattoDelMese(jobs, "2025-10", "2026-12-28").id, "secondo", "cambio a metà mese: il nuovo");
  assert.equal(contrattoDelMese(jobs, "2026-12", "2026-12-28").id, "terzo");
  assert.equal(contrattoDelMese(jobs, "2020-01", "2026-12-28").id, "terzo", "nessun contratto in quel mese");
  assert.equal(contrattoDelMese([], "2026-12", "2026-12-28"), null);
});

test("genera solo i mesi in cui il contratto è attivo, fino a quello in corso", () => {
  const oggi = "2026-12-28";
  assert.deepEqual(mesiDaGenerare(terzo, 2026, "2026-11-30"), ["2026-09", "2026-10", "2026-11"], "dall'assunzione a oggi");
  assert.deepEqual(mesiDaGenerare(primo, 2025, oggi).at(-1), "2025-10", "fino al mese di fine");
  assert.equal(mesiDaGenerare({ assunzione: "", fine: "" }, 2025, oggi).length, 12);
  assert.deepEqual(mesiDaGenerare(terzo, 2027, oggi), [], "anno futuro");
  assert.deepEqual(mesiDaGenerare(terzo, 2025, oggi), [], "prima dell'assunzione");
});
