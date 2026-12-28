import { test } from "node:test";
import assert from "node:assert/strict";
import { applyLogos, logoProposals, recognizeCompany } from "./companies.js";

const tx = (id, note, compagnia, extra = {}) => ({ id, tipo: "spesa", note, compagnia, ...extra });

test("recognizes a known brand inside the description, ignoring case, accents and apostrophes", () => {
  assert.equal(recognizeCompany("Cena mcdonald", []), "McDonald's");
  assert.equal(recognizeCompany("McDonalds drive", []), "McDonald's");
  assert.equal(recognizeCompany("Spesa all'Esselunga", []), "Esselunga");
  assert.equal(recognizeCompany("H&M saldi", []), "H&M");
});

test("matches whole words only and prefers the longest name", () => {
  assert.equal(recognizeCompany("Cooperativa sociale", []), "");
  assert.equal(recognizeCompany("Bolletta Eni Plenitude", [tx("1", "benzina", "Eni")]), "Eni Plenitude");
});

test("brands that are also common words count only as the whole description", () => {
  assert.equal(recognizeCompany("Mango e fragole", []), "");
  assert.equal(recognizeCompany("Spese generali", []), "");
  assert.equal(recognizeCompany("mango", []), "Mango");
});

test("keeps the user's own spelling of a company", () => {
  assert.equal(recognizeCompany("pranzo mcdonald", [tx("1", "x", "McDonalds")]), "McDonalds");
  assert.equal(recognizeCompany("Aperitivo da Gigi", [tx("1", "x", "Gigi")]), "Gigi");
});

test("the same description takes the logo of its latest movement", () => {
  const history = [tx("2", "Abbonamento palestra", "McFIT"), tx("1", "abbonamento palestra", "Virgin Active")];
  assert.equal(recognizeCompany("Abbonamento Palestra", history), "McFIT");
  assert.equal(recognizeCompany("Abbonamento palestra", [tx("3", "Abbonamento palestra"), ...history]), "");
});

test("deleted movements and transfers teach nothing", () => {
  const history = [tx("1", "Palestra", "McFIT", { deletedAt: "2026-01-01" }), tx("2", "Palestra", "Hype", { tipo: "trasferimento" })];
  assert.equal(recognizeCompany("Palestra", history), "");
});

test("proposes logos by company, without using what an identical description had", () => {
  const txs = [
    tx("1", "Pranzo", "McDonald's"),
    tx("2", "Pranzo"),
    tx("3", "Spesa Esselunga"),
    tx("4", "Esselunga"),
    tx("5", "Cena McDonald's"),
    tx("6", "Netflix", "Disney+"),
    tx("7", "Netflix", undefined, { deletedAt: "2026-01-01" }),
    tx("8", "Netflix", undefined, { tipo: "trasferimento" }),
  ];
  assert.deepEqual(logoProposals(txs), [
    { compagnia: "Esselunga", ids: ["3", "4"], descrizioni: ["Spesa Esselunga", "Esselunga"] },
    { compagnia: "McDonald's", ids: ["5"], descrizioni: ["Cena McDonald's"] },
  ]);
});

test("adds logos only to the chosen movements that have none", () => {
  const data = { transactions: [tx("1", "a"), tx("2", "b", "Lidl"), tx("3", "c")] };
  applyLogos(data, [{ compagnia: "Conad", ids: ["1", "2"] }]);
  assert.deepEqual(data.transactions.map((t) => t.compagnia), ["Conad", "Lidl", undefined]);
});
