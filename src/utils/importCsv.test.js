import test from "node:test";
import assert from "node:assert/strict";
import { applicaImport, categoriaCsv, CSV_COLUMNS, decodeCsv, preparaImport, readMovimenti, vociDaAbbinare } from "./importCsv.js";
import { balancesAt, cents } from "./finance.js";
import { firstYear, toCsv } from "./helpers.js";

const HEADER = "Data;Tipo;Categoria;Conto;Importo;Metodo;Note;Tag;Conto destinazione";
const csv = (...righe) => [HEADER, ...righe].join("\n");
const read = (...righe) => readMovimenti(csv(...righe));
const dati = () => ({
  accounts: [
    { id: "banca", nome: "Banca", saldoIniziale: 1000 },
    { id: "cash", nome: "Contanti", saldoIniziale: 50 },
  ],
  categories: [
    { id: "cibo", nome: "Spesa", gruppo: "Needs", ordine: 0 },
    { id: "stipendio", nome: "Stipendio", gruppo: "Entrate", ordine: 1 },
  ],
  transactions: [],
});
/** Accetta gli abbinamenti proposti e completa i metodi. */
const scelte = (righe, data, extra = {}) => {
  const voci = vociDaAbbinare(righe, data);
  return {
    categorie: { ...Object.fromEntries(voci.categorie.map((c) => [c.key, c.proposta])), ...extra.categorie },
    conti: { ...Object.fromEntries(voci.conti.map((c) => [c.key, c.proposta])), ...extra.conti },
    metodi: Object.fromEntries(voci.conti.map((c) => [c.key, { spesa: "Carta di Debito", entrata: "Accredito" }])),
  };
};

test("reads the app's own columns", () => {
  const { righe, errori } = read("2026-03-05;spesa;Spesa;Banca;12,5;Bonifico;latte;casa|frigo;");
  assert.deepEqual(errori, []);
  assert.deepEqual(righe, [{ riga: 2, data: "2026-03-05", tipo: "spesa", categoria: "Spesa", conto: "Banca", importo: 12.5, metodo: "Bonifico", note: "latte", tags: ["casa", "frigo"], contoDest: "" }]);
});

test("finds columns by name, whatever the order, case and separator", () => {
  const { righe } = readMovimenti('IMPORTO,"data",Conto,CATEGORIA,Tipo\r\n"1.234,56",05/03/2026,Banca,Spesa,Uscita\r\n');
  assert.equal(righe[0].importo, 1234.56);
  assert.equal(righe[0].data, "2026-03-05");
  assert.equal(righe[0].tipo, "spesa");
  assert.equal(readMovimenti("Data\tTipo\tCategoria\tConto\tImporto\n1/2/26\tentrata\tStipendio\tBanca\t5").righe[0].data, "2026-02-01");
});

test("names the missing columns", () => {
  assert.throws(() => readMovimenti("Data;Tipo;Importo\n"), /Categoria, Conto/);
  assert.throws(() => readMovimenti(""), /vuoto/);
});

test("keeps quoted separators, quotes and line breaks, and skips empty rows", () => {
  const { righe } = read('2026-01-01;spesa;Spesa;Banca;1;;"a; ""b""\nc";;', ";;;;;;;;", "2026-01-02;spesa;Spesa;Banca;2;;;;");
  assert.equal(righe[0].note, 'a; "b"\nc');
  assert.equal(righe[1].riga, 4);
});

test("reads amounts written in the usual ways", () => {
  const importi = ["1.234", "1,234.56", "12.5", "€ 12,50", "1.234.567", "0.125", "2 000 EUR", "0,30000000000000004"];
  const { righe, errori } = read(...importi.map((v) => `2026-01-01;spesa;Spesa;Banca;${v};;;;`));
  assert.deepEqual(errori, []);
  assert.deepEqual(righe.map((r) => r.importo), [1234, 1234.56, 12.5, 12.5, 1234567, 0.13, 2000, 0.3]);
});

test("reports bad rows with their number and keeps the good ones", () => {
  const { righe, errori } = read(
    "31/02/2026;spesa;Spesa;Banca;1;;;;",
    "01/01/0202;spesa;Spesa;Banca;1;;;;",
    "2026-01-01;giroconto;Spesa;Banca;1;;;;",
    "2026-01-01;spesa;Spesa;Banca;-5;;;;",
    "2026-01-01;spesa;Spesa;Banca;0;;;;",
    "2026-01-01;spesa;Spesa;Banca;12,3,4;;;;",
    "2026-01-01;spesa;;Banca;1;;;;",
    "2026-01-01;spesa;Spesa;;1;;;;",
    "2026-01-01;trasferimento;;Banca;1;;;;",
    "2026-01-01;spesa;Spesa;Banca;1;;;;",
  );
  assert.deepEqual(errori.map((e) => e.riga), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(righe.length, 1);
});

test("decodes UTF-8 and the Windows-1252 that Excel writes", () => {
  assert.equal(decodeCsv(new TextEncoder().encode("\uFEFFcaffè")), "caffè");
  assert.equal(decodeCsv(new Uint8Array([99, 97, 102, 102, 0xe8, 0x20, 0x80])), "caffè €");
});

test("lists categories by name and type, and accounts with the methods they need", () => {
  const data = dati();
  const { righe } = read(
    "2026-01-01;spesa;Altro;Banca;1;;;;",
    "2026-01-01;entrata;altro;banca;1;;;;",
    "2026-01-01;spesa;SPESA;Banca;1;;;;",
    "2026-01-01;entrata;Stipendio;Cassa;1;Bonifico;;;",
    "2026-01-01;trasferimento;;Banca;1;;;;Cassa",
  );
  const { categorie, conti } = vociDaAbbinare(righe, data);
  assert.deepEqual(categorie.map((c) => [c.tipo, c.nome, c.n, c.proposta]), [
    ["spesa", "Altro", 1, ""], ["entrata", "altro", 1, ""], ["spesa", "SPESA", 1, "cibo::Needs"], ["entrata", "Stipendio", 1, "stipendio::Entrate"],
  ]);
  assert.deepEqual(conti.map((c) => [c.nome, c.n, c.spesa, c.entrata, c.proposta]), [
    ["Banca", 4, true, true, "banca"], ["Cassa", 2, false, false, ""],
  ]);
});

test("builds movements like the ones typed in the app", () => {
  const data = dati();
  const { righe } = read(
    "2026-01-02;spesa;Palestra;Banca;30;;iscrizione;sport;",
    "2026-01-03;entrata;Stipendio;Banca;1500;Bonifico;;;",
    "2026-01-04;trasferimento;;Banca;100;;prelievo dal foglio;;Contanti",
  );
  const risultato = preparaImport(righe, scelte(righe, data, { categorie: { "spesa:palestra": "nuova::Wants" } }), data);
  const [spesa, entrata, giro] = risultato.movimenti;
  assert.equal(risultato.categorie[0].nome, "Palestra");
  assert.equal(risultato.categorie[0].gruppo, "Wants");
  assert.equal(spesa.categoria, risultato.categorie[0].id);
  assert.equal(spesa.gruppo, "Wants");
  assert.equal(spesa.metodo, "Carta di Debito");
  assert.equal(entrata.metodo, "Bonifico");
  assert.equal(giro.metodo, "Trasferimento");
  assert.equal(giro.categoria, null);
  assert.equal(giro.contoDest, "cash");
  assert.equal(giro.note, "Trasferimento: Banca ➔ Contanti");
});

test("leaves out skipped entries and transfers onto the same account", () => {
  const data = dati();
  const { righe } = read(
    "2026-01-02;spesa;Spesa;Vecchio;1;;;;",
    "2026-01-02;spesa;Varie;Banca;1;;;;",
    "2026-01-02;trasferimento;;Banca;1;;;;Vecchio",
    "2026-01-02;trasferimento;;Banca;1;;;;Conto",
  );
  const risultato = preparaImport(righe, scelte(righe, data, { categorie: { "spesa:varie": "skip" }, conti: { vecchio: "skip", conto: "banca" } }), data);
  assert.equal(risultato.movimenti.length, 0);
  assert.deepEqual(risultato.esclusi.map((e) => e.riga), [2, 3, 4, 5]);
});

test("flags same date and amount, and tells the near certain from the doubtful", () => {
  const data = dati();
  data.transactions = [
    { id: "a", tipo: "spesa", data: "2026-01-02", importo: 1.2, conto: "cash", note: "bar" },
    { id: "b", tipo: "spesa", data: "2026-01-02", importo: 1.2, conto: "banca", note: "Caffè" },
    { id: "c", tipo: "spesa", data: "2026-01-05", importo: 9, conto: "banca", deletedAt: "2026-01-06" },
  ];
  const { righe } = read(
    "2026-01-02;spesa;Spesa;Banca;1,20;;scritto diverso;;",
    "2026-01-02;spesa;Spesa;Banca;1,20;;;;",
    "2026-01-02;spesa;Spesa;Banca;1,20;;;;",
    "2026-01-05;spesa;Spesa;Banca;9;;;;",
  );
  const { doppioni } = preparaImport(righe, scelte(righe, data), data);
  assert.deepEqual(doppioni.map((d) => [d.riga, d.esistente.id, d.certo]), [[2, "b", true], [3, "a", false]]);
});

test("keeps today's balances when asked, and leaves future movements to their day", () => {
  const data = dati();
  data.transactions = [{ id: "a", tipo: "spesa", data: "2026-06-01", importo: 100, conto: "banca" }];
  const { righe } = read(
    "2025-01-01;spesa;Spesa;Banca;200,10;;;;",
    "2025-01-02;trasferimento;;Banca;40;;;;Contanti",
    "2027-01-01;spesa;Spesa;Banca;7;;;;",
    "2026-02-02;spesa;Nuova;Banca;1;;;;",
  );
  const risultato = preparaImport(righe, scelte(righe, data, { categorie: { "spesa:nuova": "nuova::Needs" } }), data);
  const oggi = "2026-07-01";
  const kept = applicaImport(structuredClone(data), risultato, true, oggi);
  const saldi = balancesAt(kept.accounts, kept.transactions, oggi);
  assert.deepEqual([cents(saldi.banca), cents(saldi.cash)], [900, 50]);
  assert.equal(kept.transactions.length, 5);
  assert.equal(kept.transactions[0].data, "2027-01-01");
  assert.equal(new Set(kept.transactions.map((t) => t.id)).size, 5);
  assert.equal(kept.categories.length, 3);

  const moved = applicaImport(structuredClone(data), risultato, false, oggi);
  assert.equal(moved.accounts[0].saldoIniziale, 1000);
  assert.equal(balancesAt(moved.accounts, moved.transactions, oggi).cash, 90);

  // senza le sue righe, la categoria nuova non si crea
  const without = { ...risultato, movimenti: risultato.movimenti.filter((t) => t.riga !== 5) };
  assert.equal(applicaImport(structuredClone(data), without, false, oggi).categories.length, 2);
});

test("reads back what the app exports", () => {
  const riga = ["2026-01-02", "spesa", "Spesa", "Banca", "3,5", "SDD", "- pane; e \"latte\"", "a|b", ""];
  const { righe, errori } = readMovimenti("\uFEFF" + toCsv([CSV_COLUMNS, riga]));
  assert.deepEqual(errori, []);
  assert.equal(righe[0].note, "- pane; e \"latte\"");
  assert.equal(righe[0].importo, 3.5);
  assert.deepEqual(righe[0].tags, ["a", "b"]);
});

test("starts the year pickers at the oldest movement, ignoring typos", () => {
  assert.equal(firstYear([]), 2024);
  assert.equal(firstYear([{ data: "2026-01-01" }, { data: "2019-05-05" }, { data: "0202-01-01" }]), 2019);
});

const conDueGruppi = () => {
  const data = dati();
  data.categories.push({ id: "alim", nome: "Alimentari", gruppo: "Needs|Wants", ordine: 2 });
  return data;
};
const spese = (...categorie) => read(...categorie.map((c) => `2026-01-01;spesa;${c};Banca;1;;;;`)).righe;

test("proposes a group only when the file or the category leaves no doubt", () => {
  const { categorie } = vociDaAbbinare(spese("Alimentari", "alimentari wants", "Alimentari Needs", "Spesa Needs", "Spesa Wants"), conDueGruppi());
  assert.deepEqual(categorie.map((c) => c.proposta), ["", "alim::Wants", "alim::Needs", "cibo::Needs", ""]);
  // "Spesa" esiste già: quella nuova tiene il nome del file, per non avere due categorie uguali
  assert.equal(categorie[4].nomeNuovo, "Spesa Wants");
});

test("keeps income names whole, since they have no group to add", () => {
  const { righe } = read("2026-01-01;entrata;Altre Entrate;Banca;1;;;;");
  assert.equal(vociDaAbbinare(righe, dati()).categorie[0].nomeNuovo, "Altre Entrate");
});

test("creates one category for the same new name in two groups", () => {
  const data = dati();
  const righe = spese("Palestra Needs", "Palestra Wants");
  assert.deepEqual(vociDaAbbinare(righe, data).categorie.map((c) => c.nomeNuovo), ["Palestra", "Palestra"]);
  const nuove = { "spesa:palestra needs": "nuova::Needs", "spesa:palestra wants": "nuova::Wants" };
  const { categorie, movimenti } = preparaImport(righe, scelte(righe, data, { categorie: nuove }), data);
  assert.deepEqual(categorie.map((c) => [c.nome, c.gruppo]), [["Palestra", "Needs|Wants"]]);
  assert.deepEqual(movimenti.map((m) => [m.categoria === categorie[0].id, m.gruppo]), [[true, "Needs"], [true, "Wants"]]);
});

test("exports spending categories with their group, and reads them back onto the same one", () => {
  const data = conDueGruppi();
  const catById = Object.fromEntries(data.categories.map((c) => [c.id, c]));
  const nomi = [{ categoria: "alim", gruppo: "Wants" }, { categoria: "cibo" }, { categoria: "stipendio", gruppo: "Entrate" }, { categoria: null }]
    .map((t) => categoriaCsv(t, catById));
  assert.deepEqual(nomi, ["Alimentari Wants", "Spesa Needs", "Stipendio", ""]);
  const { righe } = read(`2026-01-01;entrata;${nomi[2]};Banca;1;;;;`, `2026-01-01;spesa;${nomi[0]};Banca;1;;;;`);
  assert.deepEqual(vociDaAbbinare(righe, data).categorie.map((c) => c.proposta), ["stipendio::Entrate", "alim::Wants"]);
});
