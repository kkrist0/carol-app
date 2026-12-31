import test from "node:test";
import assert from "node:assert/strict";
import { confirmSent, recordSent, onceWithin, diffAppStates, mergeAppStates, rebaseEdits, resolveAppStateConflicts, sameTabState, syncableState } from "./stateSync.js";
import { SNAPSHOT_AUTO } from "../config/constants.js";

test("uses populated cloud state on first sync without a baseline", () => {
  const local = {
    transactions: [{ id: "shared", note: "stale local" }, { id: "local-only" }],
    contacts: [{ id: "stale-contact", nome: "Local" }],
    settings: { theme: "light" },
  };
  const remote = {
    transactions: [{ id: "shared", note: "cloud" }],
    contacts: [{ id: "cloud-contact", nome: "Cloud" }],
    settings: { theme: "dark" },
  };

  const result = mergeAppStates(null, local, remote);

  assert.deepEqual(result, { state: remote, conflicts: [] });
});

test("keeps local starter data when the cloud has no records yet", () => {
  const local = { accounts: [{ id: "starter" }] };
  const remote = { accounts: [] };

  const result = mergeAppStates(null, local, remote);

  assert.deepEqual(result.state.accounts, local.accounts);
  assert.deepEqual(result.conflicts, []);
});

test("merges independent record changes and preserves browser-only collections", () => {
  const base = {
    transactions: [{ id: "one", importo: 10 }],
    contacts: [{ id: "contact", nome: "Ada" }],
  };
  const local = {
    ...base,
    transactions: [...base.transactions, { id: "local", importo: 20 }],
  };
  const remote = {
    ...base,
    transactions: [...base.transactions, { id: "remote", importo: 30 }],
    contacts: [],
  };

  const { state, conflicts } = mergeAppStates(base, local, remote);

  assert.deepEqual(conflicts, []);
  assert.deepEqual(state.transactions.map(({ id }) => id), ["one", "remote", "local"]);
  assert.deepEqual(state.contacts, []);
});

test("reports same-record conflicts instead of silently overwriting either side", () => {
  const base = { transactions: [{ id: "one", importo: 10 }] };
  const local = { transactions: [{ id: "one", importo: 15 }] };
  const remote = { transactions: [{ id: "one", importo: 12 }] };

  const result = mergeAppStates(base, local, remote);

  assert.deepEqual(result.state.transactions, local.transactions);
  assert.deepEqual(result.conflicts, [{
    collection: "transactions",
    id: "one",
    local: local.transactions[0],
    remote: remote.transactions[0],
  }]);
  assert.deepEqual(
    resolveAppStateConflicts(result.state, result.conflicts, { "transactions:one": "local" }).transactions,
    local.transactions,
  );
});

test("detects delete-versus-edit conflicts and syncs settings and contacts", () => {
  const base = {
    transactions: [{ id: "one", importo: 10 }],
    contacts: [{ id: "contact", nome: "Ada" }],
    settings: { theme: "dark" },
  };
  const local = { ...base, transactions: [] };
  const remote = { ...base, transactions: [{ id: "one", importo: 12 }] };

  const { conflicts } = mergeAppStates(base, local, remote);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].local, undefined);
  assert.equal(conflicts[0].remote.importo, 12);
  assert.deepEqual(syncableState(base), base);
});

test("builds record-level upserts and deletes instead of resending unchanged data", () => {
  const changes = diffAppStates({
    transactions: [{ id: "keep", importo: 10 }, { id: "remove", importo: 5 }],
    settings: { theme: "dark", currency: "EUR" },
  }, {
    transactions: [{ id: "keep", importo: 10 }, { id: "add", importo: 8 }],
    settings: { theme: "light", currency: "EUR" },
  });

  assert.deepEqual(changes, {
    upserts: {
      transactions: [{ id: "add", importo: 8 }],
      settings: { theme: "light" },
    },
    deletes: { transactions: ["remove"] },
  });
});

test("does not sync the fixed account type catalog as per-user data", () => {
  assert.deepEqual(syncableState({ accountTypes: [{ tipo: "Conto corrente" }] }), {});
});

test("syncs trip-linked movements without a separate trip-expense collection", () => {
  const movement = { id: "travel-movement", tipo: "spesa", tripId: "trip-1" };
  assert.deepEqual(syncableState({
    transactions: [movement],
    tripExpenses: [{ id: "legacy-expense", tripId: "trip-1" }],
  }), { transactions: [movement] });
});

test("treats a null field and a missing field as the same value", () => {
  const base = { transactions: [{ id: "one", importo: 10 }] };
  const local = { transactions: [{ id: "one", importo: 15 }] };
  const remote = { transactions: [{ id: "one", importo: 10, note: null }] };

  const result = mergeAppStates(base, local, remote);

  assert.deepEqual(result.conflicts, []);
  assert.equal(result.state.transactions[0].importo, 15);
});

test("keeps additions, edits and deletions made while a sync was running", () => {
  const start = { transactions: [{ id: "edit", importo: 1 }, { id: "delete" }, { id: "same" }] };
  const current = { transactions: [{ id: "edit", importo: 2 }, { id: "same" }, { id: "added" }] };
  const merged = { transactions: [{ id: "edit", importo: 9 }, { id: "delete" }, { id: "same" }, { id: "cloud" }] };

  assert.deepEqual(rebaseEdits(start, current, merged).transactions, [
    { id: "edit", importo: 2 }, { id: "same" }, { id: "cloud" }, { id: "added" },
  ]);
});

test("hands a stored value out once, only while fresh", () => {
  let time = 0;
  const box = onceWithin(10_000, () => time);

  box.put("a");
  time = 10_000;
  assert.equal(box.take(), "a");
  assert.equal(box.take(), null);

  box.put("b");
  time = 20_001;
  assert.equal(box.take(), null);

  box.put("c");
  box.clear();
  assert.equal(box.take(), null);
});

test("a delivered push whose reply was lost does not bring deleted records back", () => {
  const base = { goals: [{ id: "a", nome: "A" }], settings: { theme: "dark" } };
  const pushed = { goals: [{ id: "a", nome: "A2" }, { id: "b", nome: "B" }], settings: { theme: "light" } };
  const sent = recordSent(null, base, pushed);
  const local = { goals: [], settings: { theme: "dark" } };
  const merged = mergeAppStates(confirmSent(base, sent, pushed), local, pushed);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(merged.state.goals, []);
  assert.equal(merged.state.settings.theme, "dark");
});

test("a push that never arrived leaves the base as it was", () => {
  const base = { goals: [{ id: "a", nome: "A" }] };
  const sent = recordSent(null, base, { goals: [{ id: "b", nome: "B" }] });
  assert.deepEqual(confirmSent(base, sent, base), base);
});

test("remembers every version tried, so an older delivered one is still recognised", () => {
  const base = { goals: [] };
  const first = { goals: [{ id: "a", nome: "A" }] };
  const sent = recordSent(recordSent(null, base, first), base, { goals: [{ id: "a", nome: "A2" }] });
  assert.deepEqual(confirmSent(base, sent, first), first);
  // un record che nel cloud è diverso da tutto ciò che si è spedito resta un conflitto da vedere
  assert.deepEqual(confirmSent(base, sent, { goals: [{ id: "a", nome: "altro" }] }), base);
});

test("lo stesso orario scritto in un altro formato non è una modifica", () => {
  const prima = { id: "t", importo: 5, deletedAt: "2026-12-29T08:00:00.120Z" };
  const dalCloud = { ...prima, deletedAt: "2026-12-29T08:00:00.12+00:00" };
  const result = mergeAppStates({ transactions: [prima] }, { transactions: [{ ...prima, deletedAt: null }] }, { transactions: [dalCloud] });
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.state.transactions[0].deletedAt, null);
  assert.deepEqual(diffAppStates({ transactions: [dalCloud] }, { transactions: [prima] }).upserts, {});
});

test("una quotazione cambiata da entrambe le parti non chiede: vince la più recente, lo storico si unisce", () => {
  const base = { quotes: { a: { prezzo: 9, ts: "2026-01-01T10:00:00.000Z", storico: [{ data: "2026-01-01", prezzo: 9 }] } } };
  const local = { quotes: { a: { prezzo: 12, ts: "2026-01-03T10:00:00.000Z", storico: [{ data: "2026-01-01", prezzo: 9 }, { data: "2026-01-03", prezzo: 12 }] } } };
  const remote = { quotes: { a: { prezzo: 11, ts: "2026-01-02T10:00:00+00:00", storico: [{ data: "2026-01-01", prezzo: 9 }, { data: "2026-01-02", prezzo: 11 }] } } };
  const storico = [{ data: "2026-01-01", prezzo: 9 }, { data: "2026-01-02", prezzo: 11 }, { data: "2026-01-03", prezzo: 12 }];

  for (const [mine, cloud] of [[local, remote], [remote, local]]) {
    const result = mergeAppStates(base, mine, cloud);
    assert.deepEqual(result.conflicts, []);
    assert.equal(result.state.quotes.a.prezzo, 12);
    assert.deepEqual(result.state.quotes.a.storico, storico);
  }
  // strumento tolto qui mentre il cloud aggiornava il prezzo: la quotazione orfana la toglie normalize
  assert.deepEqual(mergeAppStates(base, { quotes: {} }, remote).conflicts, []);
});

test("il valore di fine mese chiede solo se scritto a mano da entrambe le parti", () => {
  const auto = (valore) => ({ mese: "2026-01", valore, note: SNAPSHOT_AUTO });
  const mano = (valore) => ({ mese: "2026-01", valore, note: "mio" });
  const merge = (local, remote) => mergeAppStates({ portfolioSnapshots: [] }, { portfolioSnapshots: [local] }, { portfolioSnapshots: [remote] });

  for (const [local, remote, atteso] of [[auto(1), auto(2), 2], [mano(1), auto(2), 1], [auto(1), mano(2), 2]]) {
    const result = merge(local, remote);
    assert.deepEqual(result.conflicts, []);
    assert.equal(result.state.portfolioSnapshots[0].valore, atteso);
  }
  assert.equal(merge(mano(1), mano(2)).conflicts.length, 1);
});

test("la scelta di un conflitto lascia il record al suo posto", () => {
  const state = { goals: [{ id: "a" }, { id: "b", nome: "vecchio" }, { id: "c" }] };
  const conflict = { collection: "goals", id: "b", local: { id: "b", nome: "qui" }, remote: { id: "b", nome: "cloud" } };
  const risolto = resolveAppStateConflicts(state, [conflict], { "goals:b": "local" });
  assert.deepEqual(risolto.goals.map((g) => g.nome || g.id), ["a", "qui", "c"]);
  const tolto = resolveAppStateConflicts(state, [{ ...conflict, local: undefined }], { "goals:b": "local" });
  assert.deepEqual(tolto.goals.map((g) => g.id), ["a", "c"]);
});

test("un promemoria inviato non è un conflitto: lo storico è del server e \"\" vale come vuoto", () => {
  const credito = { id: "c", persona: "Ada", importo: 1, scadenza: "", note: "" };
  const voce = { id: "log", sentAt: "2026-12-30T13:23:31.392+00:00", provider: "gmail" };
  const base = { credits: [credito] };
  const remote = { credits: [{ id: "c", persona: "Ada", importo: 1, scadenza: null, note: null, remindersSent: [voce] }] };
  const { state, conflicts } = mergeAppStates(base, { credits: [{ ...credito, remindersSent: [voce] }] }, remote);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(state.credits[0].remindersSent, [voce]);
  assert.deepEqual(diffAppStates(base, { credits: [{ ...credito, remindersSent: [voce] }] }), { upserts: {}, deletes: {} });

  // una modifica vera fatta qui resta, e riceve lo storico arrivato dal server
  const cambiato = mergeAppStates(base, { credits: [{ ...credito, importo: 2 }] }, remote);
  assert.deepEqual(cambiato.conflicts, []);
  assert.deepEqual([cambiato.state.credits[0].importo, cambiato.state.credits[0].remindersSent], [2, [voce]]);
});

test("un'altra scheda con un promemoria in più non ha gli stessi dati, anche se per la sincronizzazione sì", () => {
  const credito = { id: "c", persona: "Ada", importo: 1, note: "" };
  const senza = { credits: [credito] };
  const con = { credits: [{ ...credito, remindersSent: [{ id: "log" }] }] };
  assert.equal(sameTabState(senza, con), false);
  assert.equal(sameTabState(con, structuredClone(con)), true);
  assert.equal(sameTabState(senza, { credits: [{ id: "c", persona: "Ada", importo: 1 }] }), true);
});

test("il tipo aggiunto ai vecchi desideri non è una modifica, cambiarlo sì", () => {
  const vecchio = { id: "w", nome: "Lisbona" };
  const con = (...wishlist) => ({ wishlist });
  const locale = con({ ...vecchio, tipo: "luogo" });

  assert.deepEqual(mergeAppStates(con(vecchio), locale, con()), { state: con(), conflicts: [] }, "eliminato altrove");
  const altrove = con({ ...vecchio, tipo: "luogo", nome: "Porto" });
  assert.deepEqual(mergeAppStates(con(vecchio), locale, altrove), { state: altrove, conflicts: [] }, "modificato altrove");
  assert.deepEqual(diffAppStates(con(vecchio), locale).upserts, {});
  assert.equal(diffAppStates(con(vecchio), con({ ...vecchio, tipo: "acquisto" })).upserts.wishlist.length, 1);
  assert.equal(diffAppStates(con({ ...vecchio, tipo: "acquisto" }), locale).upserts.wishlist.length, 1);
});
