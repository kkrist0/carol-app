import assert from "node:assert/strict";
import { test } from "node:test";
import { contrattiRecenti, contrattoInCorso, contrattoDelMese, mesiDaGenerare, meseDaInserire, oltreStipendio } from "./contratti.js";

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

test("la busta nuova propone il mese che manca nell'anno che si guarda", () => {
  const oggi = "2027-01-01";
  const jobs = [primo, secondo, terzo];
  const buste = (...mesi) => mesi.map((mese) => ({ mese }));
  const anno = (y, fino = 12) => buste(...Array.from({ length: fino }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`));
  assert.equal(meseDaInserire(anno(2026, 11), jobs, 2026, oggi), "2026-12", "dopo l'ultima");
  assert.equal(meseDaInserire(anno(2026).filter((b) => b.mese !== "2026-04"), jobs, 2026, oggi), "2026-04", "un buco nel mezzo");
  assert.equal(meseDaInserire(buste("2024-10"), jobs, 2025, oggi), "2025-01", "anno vuoto");
  assert.equal(meseDaInserire([], [primo], 2024, oggi), "2024-10", "contratto iniziato a metà anno");
  assert.equal(meseDaInserire(anno(2026), jobs, 2026, oggi), "2027-01", "anno completo: il mese in corso");
  assert.equal(meseDaInserire([...anno(2026), ...buste("2027-01")], jobs, 2027, oggi), "2027-02", "anche quello c'è già: il prossimo");
  assert.equal(meseDaInserire(anno(2025, 3), [], 2025, oggi), "2025-04", "senza contratti");
});

test("buoni pasto: ogni busta vale con il suo valore, anche se poi il contratto cambia", () => {
  const payslips = [
    { mese: "2026-01", jobId: "secondo", buoniPasto: 20, valoreBuono: 7 },
    { mese: "2026-02", jobId: "secondo", buoniPasto: 18, valoreBuono: 8 },
    { mese: "2026-03", jobId: "secondo" },
    { mese: "2025-12", jobId: "secondo", buoniPasto: 10, valoreBuono: 7 },
  ];
  assert.deepEqual(oltreStipendio([{ ...secondo, buonoPasto: 8 }], payslips, 2026), { buoni: { numero: 38, valore: 284 }, benefit: [] });
  assert.equal(oltreStipendio([secondo], payslips, 2024), null, "niente da mostrare");
});

test("benefit: importo del contratto o dell'anno, quanto resta, solo negli anni in cui il contratto è attivo", () => {
  const job = { ...secondo, benefitNome: "Buoni acquisto", benefitAnnuo: 250, benefitAnni: { 2025: { importo: 100, usato: 100 }, 2026: { importo: 250, usato: 149.9 } } };
  const voce = (anno) => oltreStipendio([job], [], anno)?.benefit.map(({ nome, importo, usato, resta }) => [nome, importo, usato, resta]);
  assert.deepEqual(voce(2026), [["Buoni acquisto", 250, 149.9, 100.1]]);
  assert.deepEqual(voce(2025), [["Buoni acquisto", 100, 100, 0]], "l'importo di quell'anno, non quello di oggi");
  assert.equal(voce(2027), undefined, "contratto finito nel 2026");
  assert.deepEqual(oltreStipendio([{ ...terzo, benefitAnnuo: 250 }], [], 2027).benefit.map((b) => [b.nome, b.usato, b.resta]), [["Benefit", 0, 250]]);
});
