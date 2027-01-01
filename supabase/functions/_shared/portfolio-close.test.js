import test from "node:test";
import assert from "node:assert/strict";
import { meseChiuso, simboloChiusura, simboliDaChiudere, valoreFineMese } from "./portfolio-close.js";

const swda = { id: "a", ticker: "SWDA", isin: "IE00B4L5Y983", tipo: "ETF", mercato: "Borsa Italiana" };
const op = (data, tipo, quantita, assetId = "a") => ({ assetId, data, tipo, quantita, prezzo: 1 });
const serie = (...punti) => punti.map(([data, prezzo]) => ({ data, prezzo }));
const stato = (altro) => ({ assets: [swda], trades: [op("2026-10-02", "acquisto", 3)], quotes: {}, ...altro });

test("il mese chiuso è quello prima, anche a cavallo dell'anno", () => {
  assert.equal(meseChiuso(new Date("2027-01-01T05:00:00Z")), "2026-12");
  assert.equal(meseChiuso(new Date("2027-03-31T05:00:00Z")), "2027-02");
});

test("simboli: catalogo, ticker libero, cripto solo se riconosciuta", () => {
  assert.equal(simboloChiusura(swda), "SWDA.MI");
  assert.equal(simboloChiusura({ ticker: "ENI.MI", tipo: "Azione" }), "ENI.MI");
  assert.equal(simboloChiusura({ ticker: "BTC", tipo: "Crypto" }), "BTC-EUR");
  assert.equal(simboloChiusura({ ticker: "bitcoin", tipo: "Crypto" }), null);
  assert.equal(simboloChiusura({ ticker: "", tipo: "Fondo" }), null);
  assert.equal(simboloChiusura({ ticker: "FONDO PROVA", tipo: "Fondo" }), null);
});

test("quote di fine mese per l'ultimo prezzo di quel mese", () => {
  const s = stato({ trades: [op("2026-10-02", "acquisto", 3), op("2026-12-31", "vendita", 1), op("2026-12-31", "dividendo", 3), op("2027-01-02", "acquisto", 50)] });
  const storici = new Map([["SWDA.MI", serie(["2026-11-30", 90], ["2026-12-30", 130.111], ["2026-12-31", 132.613], ["2027-01-02", 999])]]);
  assert.equal(valoreFineMese(s, "2026-12", storici), 265.23);
});

test("senza quotazione online vale l'ultimo prezzo salvato in quel mese, non uno di prima", () => {
  const storici = new Map([["SWDA.MI", []]]);
  const con = (...punti) => stato({ quotes: { a: { storico: serie(...punti) } } });
  assert.equal(valoreFineMese(con(["2026-12-10", 10], ["2026-12-20", 20]), "2026-12", storici), 60);
  assert.equal(valoreFineMese(con(["2026-11-30", 10]), "2026-12", storici), null);
  assert.equal(valoreFineMese(stato(), "2026-12", storici), null);
});

test("quotazioni non raggiungibili: si rimanda, anche se c'è un prezzo salvato", () => {
  const s = stato({ quotes: { a: { storico: serie(["2026-12-03", 10]) } } });
  assert.equal(valoreFineMese(s, "2026-12", new Map([["SWDA.MI", null]])), null);
});

test("portafoglio vuoto a fine mese: niente valore e niente simboli da scaricare", () => {
  const s = stato({ trades: [op("2026-10-02", "acquisto", 3), op("2026-11-02", "vendita", 3)] });
  assert.equal(valoreFineMese(s, "2026-12", new Map()), null);
  assert.deepEqual(simboliDaChiudere([s], "2026-12"), []);
  assert.deepEqual(simboliDaChiudere([stato(), stato()], "2026-12"), ["SWDA.MI"]);
});
