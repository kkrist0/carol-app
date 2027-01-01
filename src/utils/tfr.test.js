import assert from "node:assert/strict";
import { test } from "node:test";
import { calcolaTfr, quotaTfrAnnua, stimaBusta, versamentiCompresi } from "./tfr.js";

const OGGI = "2027-01-01";
const alfa = { id: "alfa", azienda: "Alfa", assunzione: "2025-01-01", fine: "2025-10-06" };
const beta = { id: "beta", azienda: "Beta", assunzione: "2025-10-07", fine: "" };
const mesi = (da, a) => Array.from({ length: a - da + 1 }, (_, i) => String(da + i).padStart(2, "0"));
// 27.000 di retribuzione annua: 155,42 al mese
const busta = (jobId, mese, altro) => ({ id: `${jobId}-${mese}`, jobId, mese, ral: 27000, lordo: 2000, ...altro });
const QUOTA = 155.42;
const anno = (jobId, y, da = 1, a = 12, altro) => mesi(da, a).map((m) => busta(jobId, `${y}-${m}`, altro));
const di = (t, id) => t.aziende.find((a) => a.id === id);

test("la quota stimata è la retribuzione divisa per 13,5 meno lo 0,5%", () => {
  assert.equal(Math.round((quotaTfrAnnua(27000) / 12) * 100) / 100, QUOTA);
});

test("cambio azienda: la liquidazione chiude la vecchia e non tocca la nuova, anche nello stesso mese", () => {
  const data = {
    jobs: [alfa, beta],
    payslips: [...anno("alfa", 2025, 1, 10), ...anno("beta", 2025, 10, 12)],
    tfrEntries: [{ id: "l", mese: "2025-10", tipo: "liquidazione", jobId: "alfa", data: "2025-10-20", lordo: 1600, netto: 1230 }],
  };
  const prima = calcolaTfr({ ...data, tfrEntries: [] }, OGGI);
  assert.equal(di(prima, "alfa").stato, "finito", "finito il contratto il TFR è ancora da ricevere");
  assert.equal(di(prima, "alfa").totale, 1554.2);
  assert.equal(prima.totale, 2020.46);

  const t = calcolaTfr(data, OGGI);
  assert.equal(di(t, "alfa").stato, "chiuso");
  assert.equal(di(t, "alfa").totale, 0);
  assert.equal(di(t, "alfa").chiuso.conguaglio, 45.8);
  assert.equal(di(t, "beta").totale, 466.26);
  assert.equal(t.totale, 466.26);
  assert.equal(t.serie.find((x) => x.mk === "2025-10").maturato, 310.84, "nel mese del cambio maturano tutte e due");
});

test("la quota dell'anno letta ogni tanto corregge i mesi stimati prima", () => {
  const payslips = anno("beta", 2026, 1, 8);
  payslips[5].tfrAnno = 1000;
  const t = calcolaTfr({ jobs: [beta], payslips }, OGGI);
  const quote = [...di(t, "beta").quote.values()].map((v) => v.quota);
  assert.equal(Math.round(quote.slice(0, 6).reduce((a, b) => a + b) * 100) / 100, 1000);
  assert.ok(Math.abs(quote[0] - 166.67) < 0.02, "divisa fra i mesi, non tutta nell'ultimo");
  assert.equal(quote[6], QUOTA, "dopo la lettura si torna alla stima");
  assert.equal(di(t, "beta").totale, 1310.84);
});

test("la quota dell'anno riparte a gennaio", () => {
  const payslips = [...anno("beta", 2025, 11, 12), ...anno("beta", 2026, 1, 2)];
  payslips[1].tfrAnno = 500;
  payslips[3].tfrAnno = 320;
  const t = calcolaTfr({ jobs: [beta], payslips }, OGGI);
  assert.deepEqual(di(t, "beta").anni.map((r) => r.quota), [500, 320]);
});

test("dal fondo al 31/12 si ricava la rivalutazione vera dell'anno prima", () => {
  const payslips = [
    ...anno("beta", 2025, 1, 12, { tfrFondo: 10000 }),
    ...anno("beta", 2026, 1, 3),
  ];
  payslips[11].tfrAnno = 1900;
  payslips[13].tfrFondo = 12080;
  const t = calcolaTfr({ jobs: [beta], payslips }, OGGI);
  const [a25, a26] = di(t, "beta").anni;
  assert.deepEqual([a25.inizio, a25.quota, a25.rivalutazione, a25.totale], [10000, 1900, 180, 12080]);
  assert.equal(a26.inizio, 12080, "vale da gennaio anche se scritto a febbraio");
  assert.equal(t.serie.find((x) => x.mk === "2025-12").totale, 12080, "il grafico non salta a gennaio");
});

test("i mesi prima della prima busta inserita non passano per rivalutazione", () => {
  const job = { ...beta, assunzione: "2024-03-01" };
  const payslips = [...anno("beta", 2025, 11, 12), ...anno("beta", 2026, 1, 1)];
  assert.equal(di(calcolaTfr({ jobs: [job], payslips }, OGGI), "beta").incompleto, true);
  payslips[2].tfrFondo = 3000;
  const conto = di(calcolaTfr({ jobs: [job], payslips }, OGGI), "beta");
  assert.equal(conto.incompleto, false);
  assert.deepEqual([conto.anni[0].inizio, conto.anni[0].rivalutazione, conto.anni[0].totale], [2689.16, 0, 3000]);
  assert.equal(conto.serie[0].totale, 2844.58, "c'era già: il grafico non parte da zero");
});

test("senza la cifra vera si rivaluta solo quello che c'era al 31/12", () => {
  const t = calcolaTfr({ jobs: [beta], payslips: [...anno("beta", 2025, 10, 12), ...anno("beta", 2026)] }, OGGI);
  const [a25, a26] = di(t, "beta").anni;
  assert.equal(a25.rivalutazione, 0);
  assert.equal(a26.rivalutazione, 5.76);
});

test("il fondo a zero si può leggere, e non è un campo vuoto", () => {
  const payslips = anno("beta", 2026, 1, 2, { tfrFondo: 0, tfrAnno: null });
  assert.equal(di(calcolaTfr({ jobs: [beta], payslips }, OGGI), "beta").anni[0].inizio, 0);
});

test("adesione a metà contratto: il maturato resta in azienda, il resto va al fondo con i contributi", () => {
  const job = { ...beta, assunzione: "2026-01-01", fondoDal: "2026-07-01", fondoMio: 1, fondoAzienda: 2 };
  const payslips = anno("beta", 2026);
  payslips[11].tredicesima = 1000;
  payslips[6].fondoMio = 25;
  const t = calcolaTfr({ jobs: [job], payslips }, OGGI);
  assert.equal(t.inAzienda, 932.52);
  // 6 quote di TFR, 6 mesi di contributi da 20 + 40, la tredicesima da 10 + 20 e 5 in più scritti a mano a luglio
  assert.equal(t.fondo.totale, 932.52 + 6 * 60 + 30 + 5);
  assert.equal(t.fondo.inArrivo, t.fondo.totale, "senza letture è tutto in arrivo");
  assert.equal(t.fondo.rendimento, null);
  assert.equal(t.totale, 2260.04);
});

const jobFondo = { ...beta, assunzione: "2026-01-01", fondoDal: "2026-01-01" };
const lettura = (data, valore, finoA, versato) => ({ id: data, mese: data.slice(0, 7), tipo: "valore", data, valore, finoA, versato });

test("fondo: al valore letto si aggiunge solo quello che non comprende ancora", () => {
  const t = calcolaTfr({ jobs: [jobFondo], payslips: anno("beta", 2026), tfrEntries: [lettura("2026-10-31", 1450, "2026-09")] }, OGGI);
  assert.equal(t.fondo.versato, 1398.78);
  assert.equal(t.fondo.rendimento, 51.22);
  assert.equal(t.fondo.inArrivo, 466.26);
  assert.equal(t.fondo.totale, 1916.26);
  assert.equal(t.serie.find((x) => x.mk === "2026-09").fondo, 1398.78, "prima della lettura conta il versato");
});

test("fondo aperto prima delle buste: il versato scritto fa da base, altrimenti il rendimento non si inventa", () => {
  const job = { ...jobFondo, assunzione: "2024-01-01", fondoDal: "2024-01-01" };
  const payslips = anno("beta", 2026);
  const senza = calcolaTfr({ jobs: [job], payslips, tfrEntries: [lettura("2026-10-31", 6000, "2026-09")] }, OGGI);
  assert.equal(senza.fondo.rendimento, null);
  assert.equal(senza.fondo.mancanti.length, 24);
  const con = calcolaTfr({ jobs: [job], payslips, tfrEntries: [lettura("2026-07-31", 5200, "2026-06", 5000), lettura("2026-10-31", 6000, "2026-09")] }, OGGI);
  assert.equal(con.fondo.versato, 5466.26);
  assert.equal(con.fondo.rendimento, 533.74);
  assert.equal(con.serie[0].fondo, 4222.9, "il pregresso c'era già: il grafico non parte da zero");
});

test("fondo: propone il trimestre che spiega il salto del valore", () => {
  const { fondo } = calcolaTfr({ jobs: [jobFondo], payslips: anno("beta", 2026), tfrEntries: [lettura("2026-07-31", 950, "2026-06")] }, OGGI);
  assert.deepEqual(versamentiCompresi(fondo, 1430, "2026-10-31"), { finoA: "2026-09", salto: 480, atteso: 466.26 });
  assert.equal(versamentiCompresi(fondo, 975, "2026-10-31").finoA, "2026-06", "salto piccolo: il versamento non è ancora arrivato");
  assert.equal(versamentiCompresi(fondo, 1900, "2027-01-20").finoA, "2026-12", "due trimestri insieme");
  assert.equal(versamentiCompresi({ contributi: [], letture: [] }, 900, "2026-11-15").finoA, "2026-09", "prima lettura: l'ultimo trimestre chiuso");
  assert.equal(versamentiCompresi({ contributi: [], letture: [] }, 900, "2026-09-30").finoA, "2026-06", "quello in corso non può esserci");
});

test("le vecchie correzioni restano: maturato al contratto del mese, liquidazione a quello lasciato", () => {
  const vecchia = (mese, v) => ({ id: mese, mese, maturato: 0, rivalutazione: 0, anticipo: 0, liquidazione: 0, manuale: true, ...v });
  const t = calcolaTfr({
    jobs: [alfa, beta],
    payslips: [...anno("alfa", 2025, 8, 9), ...anno("beta", 2025, 10, 12)],
    tfrEntries: [vecchia("2025-09", { maturato: 160, rivalutazione: 2 }), vecchia("2025-11", { maturato: 170, liquidazione: 300 }), vecchia("2025-12", { anticipo: 50 })],
  }, OGGI);
  assert.equal(di(t, "alfa").stato, "chiuso");
  assert.equal(di(t, "alfa").ricevuti[0].lordo, 300);
  assert.equal(di(t, "alfa").chiuso.conguaglio, -17.42);
  assert.equal(di(t, "beta").totale, 430.84, "dicembre: solo l'anticipo, il maturato resta stimato");
});

test("le buste di un contratto eliminato non spariscono", () => {
  const t = calcolaTfr({ jobs: [beta], payslips: [busta("sparito", "2025-09"), busta("beta", "2025-10")] }, OGGI);
  assert.equal(di(t, "").totale, QUOTA);
  assert.equal(t.totale, 310.84);
  assert.equal(calcolaTfr({}, OGGI).totale, 0);
});

test("i campi vuoti della busta mostrano quello che ci si aspetta di leggere", () => {
  const data = { jobs: [beta], payslips: [...anno("beta", 2025, 10, 12), ...anno("beta", 2026, 1, 2)] };
  const s = stimaBusta(data, busta("beta", "2026-03", { id: "nuova" }), OGGI);
  assert.equal(s.fondo, 466.26);
  assert.equal(s.anno, 466.26);
  assert.equal(stimaBusta({}, busta("", "2026-03"), OGGI).anno, QUOTA);
});

const arco = (jobId, da, a, altro) => {
  const out = [];
  for (let [y, m] = da.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= a; m === 12 ? (y++, m = 1) : m++) out.push(busta(jobId, `${y}-${String(m).padStart(2, "0")}`, altro));
  return out;
};

test("l'arretrato non è rivalutazione nemmeno se il fondo al 31/12 si legge anni dopo la prima busta", () => {
  const payslips = arco("beta", "2024-11", "2026-02");
  payslips.at(-1).tfrFondo = 7800;
  const conto = di(calcolaTfr({ jobs: [{ ...beta, assunzione: "2022-01-01" }], payslips }, OGGI), "beta");
  assert.deepEqual(conto.anni.map((r) => r.totale - r.inizio - r.quota - r.rivalutazione).map(Math.round), [0, 0, 0]);
  assert.ok(conto.anni[1].rivalutazione < 10, "solo la stima, non i 5.600 che c'erano già");
  assert.equal(conto.anni[1].totale, 7800);
  const totali = conto.serie.map((x) => x.totale);
  assert.ok(totali.every((v, i) => !i || v - totali[i - 1] < 200), "il grafico non salta");
  // dalla seconda lettura in poi la differenza è rivalutazione vera
  payslips[2].tfrFondo = 5900;
  assert.equal(di(calcolaTfr({ jobs: [{ ...beta, assunzione: "2022-01-01" }], payslips }, OGGI), "beta").anni[1].rivalutazione, 34.96);
});

test("dice i mesi senza busta nel mezzo, se la quota dell'anno non li copre già", () => {
  const payslips = [...anno("beta", 2024), ...anno("beta", 2026, 1, 2)];
  const mancanti = (jobs, buste) => di(calcolaTfr({ jobs, payslips: buste }, OGGI), "beta").mancanti;
  const job = { ...beta, assunzione: "2024-01-01" };
  assert.deepEqual([mancanti([job], payslips).length, mancanti([job], payslips)[0], mancanti([job], payslips).at(-1)], [12, "2025-01", "2025-12"]);
  assert.deepEqual(mancanti([job], [...anno("beta", 2026, 1, 2), busta("beta", "2026-05", { tfrAnno: 800 })]), []);
  assert.deepEqual(mancanti([{ ...job, fondoDal: "2025-01-01" }], payslips), [], "quelli del fondo li dice il fondo");
});

test("fondo: le buste non ancora inserite non fanno contare due volte i versamenti", () => {
  const conBuste = (a) => calcolaTfr({ jobs: [jobFondo], payslips: anno("beta", 2026, 1, a), tfrEntries: [lettura("2026-07-31", 950, "2026-06")] }, OGGI).fondo;
  assert.deepEqual(versamentiCompresi(conBuste(6), 1430, "2026-10-31"), { finoA: "2026-09", salto: 480, atteso: 466.26 });
  assert.equal(versamentiCompresi(conBuste(6), 970, "2026-10-31").finoA, "2026-06");
  assert.equal(versamentiCompresi(conBuste(9), 1900, "2027-01-20").finoA, "2026-12", "manca solo l'ultimo trimestre");
  const letture = [lettura("2026-07-31", 950, "2026-06")];
  assert.equal(versamentiCompresi({ contributi: [], letture }, 1430, "2026-10-31").finoA, "2026-09", "senza nessuna busta vale l'ultimo trimestre chiuso");
  assert.equal(versamentiCompresi({ contributi: [], letture }, 900, "2026-10-31").finoA, "2026-06");
});

test("fondo senza versamenti conosciuti: il valore non è tutto rendimento", () => {
  const { fondo } = calcolaTfr({ jobs: [beta], payslips: anno("beta", 2026), tfrEntries: [lettura("2026-10-31", 950, "2026-09")] }, OGGI);
  assert.deepEqual([fondo.totale, fondo.versato, fondo.rendimento], [950, null, null]);
});

test("nel mese del cambio i contributi al fondo sono solo della busta che li ha", () => {
  const nuovo = { ...beta, fondoDal: "2025-10-07", fondoMio: 1 };
  const payslips = [busta("alfa", "2025-10"), busta("beta", "2025-10")];
  assert.equal(stimaBusta({ jobs: [alfa, nuovo], payslips }, payslips[0], OGGI).contributi, null);
  assert.equal(stimaBusta({ jobs: [alfa, nuovo], payslips }, payslips[1], OGGI).contributi.mio, 20);
});

test("TFR ricevuto da un contratto senza buste: non è un conguaglio", () => {
  const t = calcolaTfr({ jobs: [alfa], tfrEntries: [{ id: "l", mese: "2025-11", tipo: "liquidazione", jobId: "alfa", data: "2025-11-10", lordo: 1600, netto: 1230 }] }, OGGI);
  assert.deepEqual([di(t, "alfa").chiuso.conguaglio, di(t, "alfa").anni[0].rivalutazione, t.totale], [0, 0, 0]);
});

test("fondo: la tredicesima si scrive netta, i contributi si calcolano sul suo lordo", () => {
  const job = { ...jobFondo, fondoMio: 1 };
  const contributo = (altro) => calcolaTfr({ jobs: [job], payslips: [busta("beta", "2026-12", altro)] }, OGGI).fondo.contributi[0].mio;
  assert.equal(contributo({ trattenute: 500, tredicesima: 1500 }), 40, "1.500 netti sono 2.000 lordi");
  assert.equal(contributo({ trattenute: 2500, tredicesima: 1500 }), 50, "trattenute oltre lo stipendio: al massimo il doppio");
  assert.equal(contributo({ trattenute: 1000, tredicesima: 2000, mensilitaLorde: true }), 40, "già al lordo: nessuna conversione");
});
