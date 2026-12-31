import test from "node:test";
import assert from "node:assert/strict";
import { calculateAmountSplit, wealthSeries, applyQuotes, budgetStatus, dailyAverage, dueLabel, isInvestment, recategorize, matchesQuery, totals, upcomingPayments, suggestTx, oldPricesDate, staleQuotes, balancesAt, cents, collectCredit, creditsExceed, portfolioTimeline, addTradeIn, followCredit, undoCollections, reopenCredit, removeCredit, repaymentAccount, repaymentAccounts, countsFrom, groupByYear, keptContaDal, mtdWindow, netWorthAt, nextOccurrence, positionOf, quoteVendibili, purgeableIds, restoreTrip, trashTrip, usableExpense, withoutPurged } from "./finance.js";
import { axisDate, dropCategory, escapeHtml, moveCategory, toCsv } from "./helpers.js";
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

test("sells only the shares held on that day and not sold later", () => {
  const compra = { tipo: "acquisto", data: "2026-01-10", quantita: 10, prezzo: 100 };
  const vendi = { tipo: "vendita", data: "2026-03-10", quantita: 8, prezzo: 110 };
  const ricompra = { ...compra, data: "2026-05-10" };
  const ops = [compra, vendi, ricompra];
  assert.equal(quoteVendibili(ops, "2026-01-09"), 0);
  assert.equal(quoteVendibili(ops, "2026-01-10"), 2);
  assert.equal(quoteVendibili(ops, "2026-03-10"), 2);
  assert.equal(quoteVendibili(ops, "2026-05-10"), 12);
  assert.equal(quoteVendibili([], "2026-05-10"), 0);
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

test("keeps CSV text from being read as a formula, but not negative numbers", () => {
  assert.equal(toCsv([["- caffè", "=1+1", "+39", "@x", "-5,50", -3]]), " - caffè; =1+1; +39; @x;-5,50;-3");
});

test("empties the trash but keeps movements of open credits and restored ones", () => {
  const trash = { deletedAt: "2026-12-01" };
  const transactions = [{ id: "open", ...trash }, { id: "paid", ...trash }, { id: "plain", ...trash }, { id: "live" }];
  const ids = purgeableIds(transactions, [
    { movimentoId: "open", importo: 10, riscosso: 4 },
    { movimentoId: "paid", importo: 10, riscosso: 10 },
  ]);

  assert.deepEqual([...ids], ["paid", "plain"]);
  // "plain" ripristinato mentre la conferma era aperta
  const now = transactions.map((t) => (t.id === "plain" ? { id: "plain" } : t));
  assert.deepEqual(withoutPurged(now, ids).map((t) => t.id), ["open", "plain", "live"]);
});

test("counts only existing accounts, and future movements from their day", () => {
  const accounts = [{ id: "bank", saldoIniziale: 100 }, { id: "cash", saldoIniziale: 0 }];
  const txs = [
    { tipo: "spesa", conto: "gone", importo: 50, data: "2026-01-01" },
    { tipo: "trasferimento", conto: "bank", contoDest: "gone", importo: 10, data: "2026-01-02" },
    { tipo: "trasferimento", conto: "bank", contoDest: "cash", importo: 5, data: "2026-01-02" },
    { tipo: "spesa", conto: "bank", importo: 20, data: "2026-08-01" },
    { tipo: "spesa", conto: "bank", importo: 30, data: "2026-08-01", contaDal: "2026-02-01" },
  ];

  assert.deepEqual(balancesAt(accounts, txs, "2026-01-31"), { bank: 85, cash: 5 });
  assert.equal(netWorthAt(accounts, txs, "2026-02-01"), 60);
  assert.equal(netWorthAt(accounts, txs, "2026-08-01"), 40);
});

test("keeps the early date only while it comes before the movement", () => {
  assert.equal(keptContaDal({ data: "2026-08-01", contaDal: "2026-02-01" }), "2026-02-01");
  assert.equal(keptContaDal({ data: "2026-01-01", contaDal: "2026-02-01" }), undefined);
  assert.equal(countsFrom({ data: "2026-01-01", contaDal: "2026-02-01" }), "2026-01-01");
});

test("moves the expenses of a deleted trip to the trash", () => {
  const data = {
    trips: [{ id: "t1" }, { id: "t2" }],
    transactions: [{ id: "a", tripId: "t1" }, { id: "b", tripId: "t1", deletedAt: "old" }, { id: "c", tripId: "t2" }],
  };
  trashTrip(data, "t1", "now");

  assert.deepEqual(data.trips, [{ id: "t2" }]);
  assert.deepEqual(data.transactions, [{ id: "a", deletedAt: "now" }, { id: "b", deletedAt: "old" }, { id: "c", tripId: "t2" }]);
});

test("removes a category with the budgets of its subcategories", () => {
  const data = { categories: [{ id: "a" }, { id: "ab" }], budgets: { a: 1, "a::x": 2, ab: 3 } };
  dropCategory(data, "a");

  assert.deepEqual(data, { categories: [{ id: "ab" }], budgets: { ab: 3 } });
});

test("escapes text before it becomes HTML", () => {
  assert.equal(escapeHtml(`<img src=x onerror="a">&'`), "&#60;img src=x onerror=&#34;a&#34;&#62;&#38;&#39;");
});

test("il rimborso si scala solo da una spesa viva o azzerata dai rimborsi", () => {
  assert.equal(usableExpense({ tipo: "spesa", importo: 10 }), true);
  assert.equal(usableExpense({ tipo: "spesa", importo: 0, deletedAt: "x" }), true);
  assert.equal(usableExpense({ tipo: "spesa", importo: 10, deletedAt: "x" }), false);
  assert.equal(usableExpense({ tipo: "entrata", importo: 10 }), false);
  assert.equal(usableExpense(undefined), false);
});

test("la quotazione di oggi sostituisce quella già salvata oggi nello storico", () => {
  const d = { assets: [{ id: "a" }, { id: "b" }], quotes: { a: { prezzo: 1, storico: [{ data: "2026-01-01", prezzo: 1 }, { data: "2026-01-02", prezzo: 2 }] } } };
  applyQuotes(d, { a: { prezzo: 3 }, b: { prezzo: 9 }, eliminato: { prezzo: 5 } }, "2026-01-02");
  assert.equal(d.quotes.eliminato, undefined);
  assert.deepEqual(d.quotes.a, { prezzo: 3, storico: [{ data: "2026-01-01", prezzo: 1 }, { data: "2026-01-02", prezzo: 3 }] });
  assert.deepEqual(d.quotes.b.storico, [{ data: "2026-01-02", prezzo: 9 }]);
});

test("groups movements by year and month, newest first, leaving transfers out of the totals", () => {
  const years = groupByYear([
    { id: "a", tipo: "spesa", importo: 0.7, data: "2025-03-02" },
    { id: "b", tipo: "entrata", importo: 100, data: "2026-01-05" },
    { id: "c", tipo: "spesa", importo: 0.1, data: "2025-03-09" },
    { id: "d", tipo: "trasferimento", importo: 500, data: "2026-02-01" },
    { id: "e", tipo: "spesa", importo: 40, data: "2025-11-20" },
  ]);

  assert.deepEqual(years.map((y) => [y.year, y.spese, y.entrate, y.saldo, y.count]), [[2026, 0, 100, 100, 2], [2025, 40.8, 0, -40.8, 3]]);
  assert.deepEqual(years[1].months.map((m) => [m.mk, m.spese, m.saldo, m.list.map((t) => t.id)]), [["2025-11", 40, -40, ["e"]], ["2025-03", 0.8, -0.8, ["a", "c"]]]);
  assert.deepEqual(groupByYear([]), []);
});

test("month to date starts at the previous month's close and never shows less than a week", () => {
  assert.deepEqual(mtdWindow("2026-03-01"), { days: 6, chiusura: "2026-02-28" });
  assert.deepEqual(mtdWindow("2026-03-02"), { days: 6, chiusura: "2026-02-28" });
  assert.deepEqual(mtdWindow("2026-03-06"), { days: 6, chiusura: "2026-02-28" });
  assert.deepEqual(mtdWindow("2026-03-07"), { days: 7, chiusura: "2026-02-28" });
  assert.deepEqual(mtdWindow("2026-03-20"), { days: 20, chiusura: "2026-02-28" });
  assert.deepEqual(mtdWindow("2027-01-01"), { days: 6, chiusura: "2026-12-31" });
});

test("chart dates show the day on short spans and month with year beyond six months", () => {
  assert.equal(axisDate("2026-01-01", "2026-03-31")("2026-01-07"), "07 gen");
  assert.equal(axisDate("2025-01-01", "2026-01-01")("2025-01-07"), "gen 25");
});

test("an investment is neither a regular expense nor savings spent twice", () => {
  const catById = { pac: { id: "pac", gruppo: "Investimenti" }, spesa: { id: "spesa", gruppo: "Needs" } };
  const list = [
    { tipo: "entrata", importo: 3380 },
    { tipo: "spesa", categoria: "spesa", importo: 1642 },
    { tipo: "spesa", categoria: "pac", importo: 200 },
    { tipo: "trasferimento", importo: 150 },
  ];
  assert.equal(isInvestment(list[2], catById), true);
  assert.deepEqual(totals(list, catById), { spese: 1642, investito: 200, entrate: 3380, saldo: 1538 });
});

test("upcoming payments include overdue ones and the next 30 days, whatever the month", () => {
  const payments = [
    { id: "nextYear", attivo: true, prossimaData: "2027-01-02" },
    { id: "overdue", attivo: true, prossimaData: "2026-11-20" },
    { id: "far", attivo: true, prossimaData: "2027-03-01" },
    { id: "paused", attivo: false, prossimaData: "2026-12-30" },
  ];
  assert.deepEqual(upcomingPayments(payments, "2026-12-29").map((p) => p.id), ["overdue", "nextYear"]);
});

test("counts every time a payment falls due in the window", () => {
  const volte = (p) => upcomingPayments([{ attivo: true, ...p }], "2026-12-30").map((x) => x.volte);
  assert.deepEqual(volte({ prossimaData: "2027-01-01", frequenza: "weekly" }), [5]); // 1, 8, 15, 22, 29 gennaio
  assert.deepEqual(volte({ prossimaData: "2027-01-01", frequenza: "weekly", rateRimanenti: 2 }), [2]);
  assert.deepEqual(volte({ prossimaData: "2026-12-20", frequenza: "monthly", giorno: 20 }), [2]); // scaduto, più il 20 gennaio
  assert.deepEqual(volte({ prossimaData: "2027-01-05", frequenza: "monthly", giorno: 5 }), [1]);
});

test("does not count a subcategory budget twice when the whole category has one", () => {
  const spesa = (categoria, sottocategoria, importo) => ({ tipo: "spesa", categoria, sottocategoria, importo });
  const txs = [spesa("casa", "Luce", 0.1), spesa("casa", "Luce", 0.2), spesa("casa", "", 60), spesa("svago", "Cinema", 30), { tipo: "entrata", categoria: "casa", importo: 99 }];
  const { righe, totale, speso } = budgetStatus({ casa: 100, "casa::Luce": 0.3, "svago::Cinema": 20 }, txs);
  assert.deepEqual(righe.map((r) => [r.key, r.speso]), [["casa", 60.3], ["casa::Luce", 0.3], ["svago::Cinema", 30]]);
  assert.equal(totale, 120);
  assert.equal(speso, 90.3);
  assert.deepEqual(budgetStatus(undefined, txs), { righe: [], totale: 0, speso: 0 });
});

test("averages the current month up to today, a past month on all its days", () => {
  assert.equal(dailyAverage(300, "2026-12", "2026-12-10"), 30);
  assert.equal(dailyAverage(280, "2026-02", "2026-12-10"), 10);
});

test("says how close a due date is", () => {
  const today = "2026-12-29";
  assert.equal(dueLabel("2026-12-30", today), "domani");
  assert.equal(dueLabel("2026-12-29", today), "oggi");
  assert.equal(dueLabel("2027-01-02", today), "tra 4 giorni");
  assert.equal(dueLabel("2026-12-28", today), "scaduto ieri");
  assert.equal(dueLabel("2026-12-19", today), "scaduto da 10 giorni");
  assert.equal(dueLabel("2027-03-01", today), "");
});

test("the search also finds amounts and dates", () => {
  const t = { importo: 1540.5, data: "2026-12-04" };
  assert.ok(matchesQuery(t, "Spesa settimanale", "sett"));
  assert.ok(matchesQuery(t, "", "1540,5"));
  assert.ok(matchesQuery(t, "", "1.540"));
  assert.ok(matchesQuery(t, "", "04/12"));
  assert.ok(!matchesQuery(t, "Spesa", "540"));
});

test("quotazioni da rifare dopo 15 minuti, e data dei prezzi se non sono di oggi", () => {
  const now = Date.parse("2026-12-29T12:00:00");
  const fresca = { aggiornato: new Date(now - 60000).toISOString() };
  const vecchia = { aggiornato: new Date("2026-12-27T10:00:00").toISOString() };
  const senza = {};
  assert.deepEqual(staleQuotes([fresca, vecchia, senza], now), [vecchia, senza]);
  assert.equal(oldPricesDate([fresca, vecchia, senza], "2026-12-29"), "2026-12-27");
  assert.equal(oldPricesDate([fresca], "2026-12-29"), "");
  assert.equal(oldPricesDate([senza], "2026-12-29"), "");
});

test("propone conto, metodo e categoria dai movimenti già fatti", () => {
  const conti = [{ id: "banca", tipo: "Conto corrente" }, { id: "cassa", tipo: "Contanti" }];
  const storia = [
    { tipo: "spesa", note: "ETF", conto: "banca", metodo: "Investimento", categoria: "etf" },
    { tipo: "spesa", note: "Bar Roma", conto: "banca", metodo: "Wallet Digitale", categoria: "bar", gruppo: "Wants" },
    { tipo: "spesa", note: "Esselunga", conto: "banca", metodo: "Carta di Credito", categoria: "spesa", sottocategoria: "Casa" },
    { tipo: "spesa", note: "Vecchio", conto: "sparito", metodo: "SDD", categoria: "x" },
  ];
  assert.deepEqual(suggestTx(storia, conti, { tipo: "spesa" }), { conto: "banca", metodo: "Wallet Digitale", categoria: "", sottocategoria: "", gruppo: "" });
  assert.deepEqual(suggestTx(storia, conti, { tipo: "spesa", note: "essel" }), { conto: "banca", metodo: "Carta di Credito", categoria: "spesa", sottocategoria: "Casa", gruppo: "" });
  // conto scelto a mano: il metodo segue il conto, e sui contanti non è la carta
  assert.equal(suggestTx(storia, conti, { tipo: "spesa", note: "bar roma", conto: "cassa" }).metodo, "Contanti");
  assert.equal(suggestTx([], conti, { tipo: "entrata" }).metodo, "Bonifico");
});

test("cambia categoria a più movimenti dello stesso verso e permette di tornare indietro", () => {
  const list = [
    { id: "a", tipo: "spesa", categoria: "vecchia", sottocategoria: "Bar", gruppo: "Needs" },
    { id: "b", tipo: "spesa", categoria: "vecchia", gruppo: "Wants" },
    { id: "c", tipo: "entrata", categoria: "stipendio", gruppo: "Entrate" },
    { id: "d", tipo: "trasferimento", categoria: null },
    { id: "e", tipo: "spesa", categoria: "vecchia" },
  ];
  const prima = recategorize(list, new Set(["a", "b", "c", "d"]), { id: "nuova", gruppo: "Wants" });
  assert.deepEqual(list.map((t) => t.categoria), ["nuova", "nuova", "stipendio", null, "vecchia"]);
  assert.deepEqual([list[0].gruppo, list[0].sottocategoria], ["Wants", ""]);
  assert.deepEqual(prima.map((t) => [t.id, t.categoria, t.gruppo]), [["a", "vecchia", "Needs"], ["b", "vecchia", "Wants"]]);
});

test("senza un conto scelto l'eccedenza torna sul conto della spesa", () => {
  const d = {
    accounts: [{ id: "primo" }, { id: "carta" }],
    categories: [],
    credits: [{ id: "c", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" }],
    transactions: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta" }],
  };
  collectCredit(d, "c", { importo: 25, data: "2026-02-01" });
  const [extra, spesa] = d.transactions;
  assert.deepEqual([extra.tipo, extra.importo, extra.conto], ["entrata", 5, "carta"]);
  assert.equal(spesa.importo, 0);
  assert.ok(spesa.deletedAt);
  assert.equal(d.credits[0].riscosso, 25);
  assert.deepEqual(spesa.tags, []);

  // se il conto della spesa è archiviato, i soldi vanno su uno aperto
  const chiuso = {
    accounts: [{ id: "primo" }, { id: "carta", archiviato: true }],
    categories: [],
    credits: [{ id: "c", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" }],
    transactions: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta" }],
  };
  collectCredit(chiuso, "c", { importo: 25, data: "2026-02-01" });
  assert.equal(chiuso.transactions[0].conto, "primo");
});

test("un credito non collegato si rimborsa sul conto scelto", () => {
  const d = { accounts: [{ id: "a" }, { id: "b" }], categories: [], transactions: [], credits: [{ id: "c", persona: "Ada", descrizione: "cena", importo: 10, riscosso: 0 }] };
  collectCredit(d, "c", { importo: 10, data: "2026-02-01", conto: "b" });
  assert.deepEqual(d.transactions.map((t) => [t.importo, t.conto, t.note]), [[10, "b", "Rimborso da Ada: cena"]]);
});

test("tre quote uguali non superano la spesa per un errore di arrotondamento", () => {
  assert.equal(creditsExceed([0.38 + 0.38, 0.38], 1.14), false);
  assert.equal(creditsExceed([0.38 + 0.38, 0.39], 1.14), true);
});

test("un'operazione registra il suo movimento", () => {
  const d = { transactions: [], categories: [] };
  const acquisto = { id: "o", assetId: "x", tipo: "acquisto", data: "2026-01-10", quantita: 3, prezzo: 0.1, commissioni: 1 };
  addTradeIn(d, acquisto, "banca", "ETF World");
  addTradeIn(d, { ...acquisto, id: "p", tipo: "vendita", data: "2026-02-10" }, "banca", "ETF World");
  addTradeIn(d, { ...acquisto, id: "q", tipo: "dividendo" }, "banca", "ETF World");
  // questo dividendo è tutto commissioni: non entra niente
  assert.deepEqual(d.transactions.map((t) => [t.tipo, t.importo, t.note]), [["entrata", -0.7, "Vendita ETF World"], ["spesa", 1.3, "Acquisto ETF World"]]);
  assert.equal(d.trades[0].linkedTxId, d.transactions[1].id);
});

test("un mese senza prezzo vale quanto è costato, non zero", () => {
  const trades = [
    { assetId: "x", tipo: "acquisto", data: "2026-01-10", quantita: 2, prezzo: 50 },
    { assetId: "y", tipo: "acquisto", data: "2026-02-10", quantita: 1, prezzo: 30 },
  ];
  const righe = portfolioTimeline(trades, { x: { "2026-02": 60 } }, { "2026-03": { valore: 200 } }, "2026-03");
  assert.deepEqual(righe.map((r) => [r.mese, r.Investito, r.Valore, r.stima]), [
    ["2026-01", 100, 100, true],
    ["2026-02", 130, 150, true],
    ["2026-03", 130, 200, false],
  ]);
  // il mese in corso non si stima
  assert.equal(portfolioTimeline(trades, {}, {}, "2026-02").at(-1).Valore, 0);
});

test("un dividendo accredita il conto scelto", () => {
  const d = { trades: [], transactions: [], categories: [] };
  addTradeIn(d, { id: "q", assetId: "x", tipo: "dividendo", data: "2026-03-01", quantita: 10, prezzo: 0.5, commissioni: 1 }, "banca", "ETF World");
  assert.deepEqual(d.transactions.map((t) => [t.tipo, t.importo, t.note, t.conto]), [["entrata", 4, "Dividendo ETF World", "banca"]]);
  assert.equal(d.trades[0].linkedTxId, d.transactions[0].id);
});

test("eliminare il movimento di un rimborso riapre il credito, ripristinarlo lo richiude", () => {
  const d = { credits: [{ id: "c", persona: "Ada", importo: 40, riscosso: 0 }], transactions: [], categories: [], accounts: [] };
  collectCredit(d, "c", { importo: 40, data: "2026-02-01", conto: "banca", id: "r" });
  const [rimborso] = d.transactions;
  const eliminato = { ...rimborso, deletedAt: "x" };
  followCredit(d, rimborso, eliminato);
  assert.equal(d.credits[0].riscosso, 0);
  followCredit(d, eliminato, rimborso);
  assert.equal(d.credits[0].riscosso, 40);
  followCredit(d, rimborso, { ...rimborso, importo: 15 });
  assert.equal(d.credits[0].riscosso, 15);
});

test("annullare un rimborso rimette credito e spesa com'erano", () => {
  const prima = {
    credits: [{ id: "c", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" }],
    expenses: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta", tags: ["Da prendere 20 euro"] }],
  };
  const d = { credits: prima.credits.map((c) => ({ ...c })), transactions: prima.expenses.map((t) => ({ ...t })), categories: [], accounts: [{ id: "carta" }] };
  collectCredit(d, "c", { importo: 25, data: "2026-02-01", conto: "carta", id: "r", extraId: "x" });
  undoCollections(d, prima, ["r", "x"]);
  assert.deepEqual(d.credits, prima.credits);
  assert.deepEqual(d.transactions, prima.expenses);
});

test("riaprire un credito collegato rimette l'importo sulla spesa e cestina l'eccedenza, e si può annullare", () => {
  const prima = {
    credits: [{ id: "c", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" }],
    expenses: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta", tags: [] }],
  };
  const d = { credits: prima.credits.map((c) => ({ ...c })), transactions: prima.expenses.map((t) => ({ ...t })), categories: [], accounts: [{ id: "carta" }] };
  collectCredit(d, "c", { importo: 25, data: "2026-02-01", conto: "carta", extraId: "x" });
  const incassato = {
    credits: d.credits.map((c) => ({ ...c })),
    expenses: d.transactions.map((t) => ({ ...t })),
  };

  reopenCredit(d, "c");
  const spesa = d.transactions.find((t) => t.id === "s");
  assert.deepEqual([spesa.importo, spesa.deletedAt, d.credits[0].riscosso], [20, undefined, 0]);
  assert.ok(d.transactions.find((t) => t.id === "x").deletedAt);
  assert.deepEqual(spesa.tags, ["Da prendere 20 euro"]);

  undoCollections(d, incassato, []);
  assert.deepEqual(d.credits, incassato.credits);
  assert.deepEqual(d.transactions, incassato.expenses);
});

test("riaprire un credito non tocca la quota degli altri sulla stessa spesa, né una spesa non disponibile", () => {
  const d = {
    accounts: [], categories: [],
    transactions: [{ id: "s", tipo: "spesa", importo: 40, data: "2026-01-05", conto: "carta" }],
    credits: [
      { id: "a", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" },
      { id: "b", persona: "Bea", importo: 20, riscosso: 0, movimentoId: "s" },
    ],
  };
  collectCredit(d, "a", { importo: 20, data: "2026-02-01" });
  collectCredit(d, "b", { importo: 5, data: "2026-02-01" });
  reopenCredit(d, "a");
  assert.equal(d.transactions[0].importo, 35);
  assert.deepEqual(d.credits.map((c) => c.riscosso), [0, 5]);

  d.transactions[0].deletedAt = "x";
  reopenCredit(d, "b");
  assert.equal(d.credits[1].riscosso, 5);
});

test("trascinare una categoria la sposta anche di un posto in giù, e in un altro gruppo la mette prima di quella scelta", () => {
  const nuovi = () => ({ categories: [
    { id: "a", gruppo: "Needs", ordine: 0 },
    { id: "b", gruppo: "Needs", ordine: 1 },
    { id: "c", gruppo: "Needs", ordine: 2 },
    { id: "w", gruppo: "Wants", ordine: 3 },
  ] });
  const ordine = (d) => [...d.categories].sort((x, y) => x.ordine - y.ordine).map((c) => c.id).join("");
  const muovi = (...args) => moveCategory(nuovi(), ...args);

  assert.equal(ordine(muovi("a", "Needs", "b", "Needs")), "bacw");
  assert.equal(ordine(muovi("c", "Needs", "a", "Needs")), "cabw");
  assert.equal(ordine(muovi("a", "Needs", null, "Needs")), "bcwa");

  const altrove = muovi("a", "Needs", "w", "Wants");
  assert.equal(ordine(altrove), "bcaw");
  assert.equal(altrove.categories.find((c) => c.id === "a").gruppo, "Wants");
});

const cena = () => ({
  accounts: [{ id: "fineco", saldoIniziale: 0 }, { id: "bbva", saldoIniziale: 0 }],
  categories: [],
  credits: [{ id: "c", persona: "Marco", descrizione: "cena", importo: 10, riscosso: 0, movimentoId: "s" }],
  transactions: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "fineco", tags: ["Da prendere 10 euro"] }],
});
const saldi = (d) => balancesAt(d.accounts, d.transactions.filter((t) => !t.deletedAt), "2026-12-31");

test("un rimborso su un altro conto riduce la spesa e sposta i soldi con un trasferimento", () => {
  const d = cena();
  collectCredit(d, "c", { importo: 10, data: "2026-02-01", conto: "bbva", id: "r" });
  const t = d.transactions.find((x) => x.id === "r");
  assert.deepEqual([t.tipo, t.importo, t.conto, t.contoDest, t.creditoId, t.categoria], ["trasferimento", 10, "fineco", "bbva", "c", null]);
  assert.equal(d.transactions.find((x) => x.id === "s").importo, 10);
  assert.deepEqual(saldi(d), { fineco: -20, bbva: 10 });
});

test("l'eccedenza di un rimborso su un altro conto entra lì, e «Annulla» toglie tutti e due i movimenti", () => {
  const d = cena();
  const prima = { credits: d.credits.map((c) => ({ ...c })), expenses: d.transactions.map((t) => ({ ...t })) };
  collectCredit(d, "c", { importo: 25, data: "2026-02-01", conto: "bbva", id: "r", extraId: "x" });
  assert.deepEqual(d.transactions.filter((t) => t.creditoId === "c").map((t) => [t.id, t.tipo, t.importo, t.contoDest || t.conto]).sort(), [["r", "trasferimento", 20, "bbva"], ["x", "entrata", 5, "bbva"]]);
  assert.deepEqual(saldi(d), { fineco: -20, bbva: 25 });
  undoCollections(d, prima, ["r", "x"]);
  assert.deepEqual(d.transactions, prima.expenses);
  assert.deepEqual(d.credits, prima.credits);
});

test("riaprire un rimborso arrivato su un altro conto rimette la spesa e cestina il trasferimento", () => {
  const d = cena();
  collectCredit(d, "c", { importo: 25, data: "2026-02-01", conto: "bbva", id: "r" });
  reopenCredit(d, "c");
  assert.equal(d.transactions.find((t) => t.id === "s").importo, 20);
  assert.equal(d.credits[0].riscosso, 0);
  assert.deepEqual(saldi(d), { fineco: -20, bbva: 0 });
});

test("eliminare il trasferimento di un rimborso rimette la spesa, ripristinarlo la riduce di nuovo", () => {
  const d = cena();
  d.credits[0].importo = 20;
  collectCredit(d, "c", { importo: 20, data: "2026-02-01", conto: "bbva", id: "r" });
  const spesa = d.transactions.find((t) => t.id === "s");
  const trasferimento = d.transactions.find((t) => t.id === "r");
  assert.ok(spesa.deletedAt);
  const eliminato = { ...trasferimento, deletedAt: "x" };

  followCredit(d, trasferimento, eliminato);
  assert.deepEqual([spesa.importo, spesa.deletedAt, d.credits[0].riscosso], [20, undefined, 0]);
  assert.deepEqual(spesa.tags, ["Da prendere 20 euro"]);

  followCredit(d, eliminato, trasferimento);
  assert.deepEqual([spesa.importo, d.credits[0].riscosso], [0, 20]);
  assert.ok(spesa.deletedAt);

  followCredit(d, trasferimento, { ...trasferimento, importo: 15 });
  assert.deepEqual([spesa.importo, spesa.deletedAt, d.credits[0].riscosso], [5, undefined, 15]);
});

test("ci si fa rimborsare su conti aperti con IBAN o in contanti, e si propone quello chiesto", () => {
  const accounts = [
    { id: "senza", tipo: "Conto corrente", iban: " " },
    { id: "iban", tipo: "Conto corrente", iban: "IT00X" },
    { id: "cassa", tipo: "Contanti" },
    { id: "vecchio", tipo: "Contanti", archiviato: true },
  ];
  assert.deepEqual(repaymentAccounts(accounts).map((a) => a.id), ["iban", "cassa"]);

  const d = { accounts, transactions: [{ id: "s", conto: "iban" }] };
  assert.equal(repaymentAccount(d, { contoRimborso: "cassa", movimentoId: "s" }), "cassa");
  assert.equal(repaymentAccount(d, { contoRimborso: "vecchio", movimentoId: "s" }), "iban");
  assert.equal(repaymentAccount(d, {}), "senza");
});

test("eliminando un credito i rimborsi restano, oppure spariscono con lui, e Annulla rimette tutto", () => {
  const prima = { credits: [{ id: "c", persona: "Ada", importo: 10, riscosso: 0, movimentoId: null }], expenses: [] };
  const d = { accounts: [{ id: "a" }], categories: [], transactions: [], credits: prima.credits.map((c) => ({ ...c })) };
  collectCredit(d, "c", { importo: 10, data: "2026-02-01", conto: "a", id: "r" });
  const incassato = { credits: d.credits.map((c) => ({ ...c })), expenses: d.transactions.map((t) => ({ ...t })) };

  removeCredit(d, "c", false);
  assert.deepEqual([d.credits.length, d.transactions[0].deletedAt], [0, undefined]);
  undoCollections(d, incassato, []);

  removeCredit(d, "c", true);
  assert.equal(d.credits.length, 0);
  assert.ok(d.transactions[0].deletedAt);
  undoCollections(d, incassato, []);
  assert.deepEqual(d.credits, incassato.credits);
  assert.deepEqual(d.transactions, incassato.expenses);
});

test("eliminando anche i rimborsi di un credito collegato la spesa torna intera", () => {
  const d = {
    accounts: [{ id: "carta" }, { id: "banca" }], categories: [],
    transactions: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta", tags: [] }],
    credits: [{ id: "c", persona: "Ada", importo: 20, riscosso: 0, movimentoId: "s" }],
  };
  collectCredit(d, "c", { importo: 25, data: "2026-02-01", conto: "banca", id: "r", extraId: "x" });
  removeCredit(d, "c", true);
  const spesa = d.transactions.find((t) => t.id === "s");
  assert.deepEqual([spesa.importo, spesa.deletedAt, spesa.tags, d.credits.length], [20, undefined, [], 0]);
  assert.equal(d.transactions.find((t) => t.id === "r"), undefined);
  assert.ok(d.transactions.find((t) => t.id === "x").deletedAt);
});

test("un credito eliminato non lascia nel cestino trasferimenti che conterebbero due volte", () => {
  const nuovo = () => {
    const d = {
      accounts: [{ id: "carta" }, { id: "banca" }], categories: [],
      transactions: [{ id: "s", tipo: "spesa", importo: 20, data: "2026-01-05", conto: "carta", tags: [] }],
      credits: [{ id: "c", persona: "Ada", importo: 10, riscosso: 0, movimentoId: "s" }],
    };
    collectCredit(d, "c", { importo: 10, data: "2026-02-01", conto: "banca", id: "r" });
    return d;
  };
  const trasferimento = (d) => d.transactions.find((t) => t.id === "r");

  // già nel cestino per un "Riapri": sparisce anche eliminando solo il credito, e Annulla lo rimette
  const riaperto = nuovo();
  reopenCredit(riaperto, "c");
  const prima = structuredClone({ credits: riaperto.credits, expenses: riaperto.transactions });
  removeCredit(riaperto, "c", false);
  assert.equal(trasferimento(riaperto), undefined);
  undoCollections(riaperto, prima, []);
  assert.deepEqual(riaperto.transactions, prima.expenses);

  // spesa cestinata a mano: l'importo non risale, quindi il trasferimento resta recuperabile
  const cestinata = nuovo();
  cestinata.transactions.find((t) => t.id === "s").deletedAt = "x";
  removeCredit(cestinata, "c", true);
  assert.ok(trasferimento(cestinata).deletedAt);
});

test("vendita e acquisto dello stesso giorno: l'ordine di inserimento non cambia il guadagno", () => {
  const compra = { tipo: "acquisto", data: "2026-01-05", quantita: 10, prezzo: 100 };
  const vendi = { tipo: "vendita", data: "2026-01-05", quantita: 4, prezzo: 110 };
  for (const ops of [[compra, vendi], [vendi, compra]]) {
    const p = positionOf(ops);
    assert.deepEqual([p.qta, p.medio, p.realizzato], [6, 100, 40]);
  }
  // vendere tutto e ricomprare lo stesso giorno è un ordine valido: non si tocca
  const prima = { ...compra, data: "2026-01-01" };
  const tutto = { ...vendi, quantita: 10 };
  assert.equal(positionOf([prima, tutto, { ...compra, prezzo: 120 }]).realizzato, 100);
});

test("dividere una spesa non perde centesimi e rispetta gli importi scritti a mano", () => {
  const auto = { manualAmount: false };
  assert.deepEqual(calculateAmountSplit(10, [auto, auto, auto]).amounts, [3.34, 3.33, 3.33]);
  const misto = calculateAmountSplit("10", [{ manualAmount: true, importo: "4.5" }, auto, auto]);
  assert.deepEqual(misto.amounts, [4.5, 2.75, 2.75]);
  assert.equal(misto.unallocatedCents, 0);
  const troppo = calculateAmountSplit(10, [{ manualAmount: true, importo: 12 }, auto]);
  assert.deepEqual([troppo.amounts, troppo.remainingCents], [[12, 0], -200]);
});

test("l'andamento parte dai saldi iniziali e segue i movimenti giorno per giorno", () => {
  const conti = [{ id: "a", saldoIniziale: 100 }, { id: "b", saldoIniziale: 50 }];
  const txs = [
    { tipo: "entrata", data: "2026-01-01", conto: "a", importo: 10 },
    { tipo: "spesa", data: "2026-03-02", conto: "a", importo: 30 },
    { tipo: "trasferimento", data: "2026-03-02", conto: "a", contoDest: "b", importo: 20 },
    { tipo: "spesa", data: "2026-03-03", conto: "b", importo: 5 }, // dopo oggi: non ancora
  ];
  assert.deepEqual(wealthSeries(conti, txs, 2, "2026-03-03", "2026-03-02"), [
    { iso: "2026-03-01", valore: 160 }, { iso: "2026-03-02", valore: 130 }, { iso: "2026-03-03", valore: 130 },
  ]);
  const anno = wealthSeries(conti, txs, 365, "2026-03-03", "2026-03-03");
  assert.ok(anno.length <= 42);
  assert.deepEqual(anno.at(-1), { iso: "2026-03-03", valore: 125 });
});

test("annullare l'eliminazione di un viaggio rimette le sue spese, non quelle già nel cestino", () => {
  const prima = {
    trips: [{ id: "v", nome: "Grecia" }, { id: "w" }],
    transactions: [{ id: "a", tripId: "v" }, { id: "b", tripId: "v", deletedAt: "2026-01-01" }, { id: "c", tripId: "w" }, { id: "d", deletedAt: "2026-01-02" }],
  };
  const dati = structuredClone(prima);
  trashTrip(dati, "v");
  restoreTrip(dati, "v", prima);
  assert.deepEqual(dati.transactions, prima.transactions);
  assert.deepEqual(dati.trips.map((t) => t.id).sort(), ["v", "w"]);
});
