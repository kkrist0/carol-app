import assert from "node:assert/strict";
import { test } from "node:test";
import { daOpenLibrary, daTmdb, dividiWishlist, perTipo, seguiSpesa, statoDi, testoAcquisti } from "./wishlist.js";

const giorno = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test("lo stato di un luogo segue le date del viaggio collegato", () => {
  const w = { id: "w", tipo: "luogo", tripId: "t" };
  const viaggio = (da, a) => [{ id: "t", partenza: giorno(da), ritorno: giorno(a) }];
  assert.equal(statoDi(w, viaggio(3, 9)).stato, "prenotato");
  assert.equal(statoDi(w, viaggio(-1, 1)).stato, "corso");
  assert.equal(statoDi(w, viaggio(0, 0)).stato, "corso");
  assert.deepEqual(statoDi(w, viaggio(-9, -1)), { stato: "fatto", il: giorno(-1), trip: viaggio(-9, -1)[0] });
  assert.equal(statoDi(w, []).stato, "sospeso", "viaggio eliminato");
  assert.equal(statoDi({ id: "w", tipo: "luogo" }, []).stato, "sospeso");
  assert.deepEqual(statoDi({ id: "w", tipo: "libro", fattoIl: "2026-01-02" }, []), { stato: "fatto", il: "2026-01-02" });
});

test("prima i prenotati, poi per priorità; il totale conta solo ciò che è in sospeso", () => {
  const trips = [{ id: "t", partenza: giorno(5), ritorno: giorno(6) }];
  const out = dividiWishlist([
    { id: "a", tipo: "altro", priorita: "bassa", costo: 0.1 },
    { id: "b", tipo: "acquisto", priorita: "alta", costo: 0.2 },
    { id: "c", tipo: "acquisto", costo: null },
    { id: "d", tipo: "luogo", tripId: "t", costo: 900 },
    { id: "e", tipo: "libro", fattoIl: "2026-01-01", costo: 50 },
    { id: "f", tipo: "libro", fattoIl: "2026-02-01" },
  ], trips);
  assert.deepEqual(out.aperti.map((x) => x.w.id), ["d", "b", "c", "a"]);
  assert.deepEqual(out.fatti.map((x) => x.w.id), ["f", "e"]);
  assert.equal(out.prenotati, 1);
  assert.equal(out.sospesi, 3);
  assert.equal(out.totale, 0.3);
});

test("gli acquisti vanno per costo e si condividono solo quelli in sospeso, con le note", () => {
  const list = [
    { id: "a", tipo: "acquisto", nome: "Regalo", costo: 0, priorita: "alta" },
    { id: "b", tipo: "acquisto", nome: "Stampante", costo: 179, link: "https://example.com/s", note: "Colore nero", priorita: "alta" },
    { id: "c", tipo: "acquisto", nome: "Cuffie", costo: 30.5 },
    { id: "d", tipo: "acquisto", nome: "Presa", costo: 5, fattoIl: "2026-01-01" },
    { id: "e", tipo: "libro", nome: "Libro", costo: 1 },
  ];
  assert.equal(
    testoAcquisti(list).replaceAll("\u00a0", " "),
    "La mia wishlist\n\nCuffie: 30,50 €\n\nStampante: 179,00 €\nColore nero\nhttps://example.com/s\n\nRegalo",
  );
  assert.equal(testoAcquisti(list.slice(3)), "");
});

test("cambiando tipo restano solo i campi che gli appartengono", () => {
  const luogo = { id: "w", tipo: "luogo", nome: "N", note: "x", paese: "Italy", citta: "Roma", lat: 1, lon: 2, tripId: "t" };
  assert.deepEqual(perTipo({ ...luogo, tipo: "acquisto" }), { id: "w", tipo: "acquisto", nome: "N", note: "x" });
  assert.deepEqual(perTipo(luogo), luogo);
  const conTutto = { id: "w", link: "l", foto: "f" };
  assert.deepEqual(perTipo({ ...conTutto, tipo: "luogo" }), { id: "w", tipo: "luogo" });
  assert.deepEqual(perTipo({ ...conTutto, tipo: "acquisto" }), { id: "w", link: "l", tipo: "acquisto" });
  for (const tipo of ["video", "libro", "altro"]) assert.deepEqual(perTipo({ ...conTutto, tipo }), { ...conTutto, tipo });
  assert.deepEqual(
    perTipo({ id: "v", tipo: "libro", autore: "A", anno: "1980", formato: "film" }),
    { id: "v", tipo: "libro", autore: "A", anno: "1980" },
  );
});

test("TMDB: niente persone, date e locandine possono mancare", () => {
  const out = daTmdb([
    { id: 1, media_type: "movie", title: "Dune", release_date: "2021-09-15", poster_path: "/d.jpg", overview: "Non serve" },
    { id: 2, media_type: "person", name: "Tizio" },
    { id: 3, media_type: "tv", name: "Dark", first_air_date: "", poster_path: null },
  ]);
  assert.deepEqual(out, [
    { chiave: "movie/1", nome: "Dune", formato: "film", anno: "2021", foto: "https://image.tmdb.org/t/p/w342/d.jpg", link: "https://www.themoviedb.org/movie/1" },
    { chiave: "tv/3", nome: "Dark", formato: "serie", anno: "", foto: "", link: "https://www.themoviedb.org/tv/3" },
  ]);
  assert.deepEqual(daTmdb(undefined), []);
});

test("Open Library: vale l'edizione italiana, altrimenti l'opera; i doppioni si uniscono", () => {
  const ed = (title, language, cover_i) => ({ docs: [{ title, language, cover_i }] });
  const out = daOpenLibrary([
    { key: "/works/1", title: "Confession of Zeno", author_name: ["Italo Svevo"], first_publish_year: 1930, cover_i: 5, editions: ed("La coscienza di Zeno", ["ita"], 7) },
    { key: "/works/2", title: "La Coscienza di Zeno.", author_name: ["Italo Svevo"], cover_i: 9 },
    { key: "/works/3", title: "Atomic Habits", author_name: ["James Clear"], first_publish_year: 2016, cover_i: 11, editions: ed("Hábitos Atómicos", ["spa"], 12) },
    { key: "/works/4", title: "Senza niente" },
    { key: "/works/5", title: "X", cover_i: 13, editions: ed("Ics", ["ita"]) },
  ]);
  const foto = (n) => `https://covers.openlibrary.org/b/id/${n}-M.jpg`;
  assert.deepEqual(out.map(({ nome, autore, anno, foto: f }) => [nome, autore, anno, f]), [
    ["La coscienza di Zeno", "Italo Svevo", "1930", foto(7)],
    ["Atomic Habits", "James Clear", "2016", foto(11)],
    ["Senza niente", "", "", ""],
    ["Ics", "", "", foto(13)],
  ]);
  assert.equal(out[0].link, "https://openlibrary.org/works/1");
});

test("un acquisto registrato segue la sua spesa: cestino, ripristino e cambio di data", () => {
  const d = { wishlist: [{ id: "w", tipo: "acquisto", txId: "x", fattoIl: "2026-01-01" }, { id: "altro", tipo: "acquisto", fattoIl: "2026-01-01" }] };
  seguiSpesa(d, { id: "x", data: "2026-01-01", deletedAt: "2026-02-01T10:00:00Z" });
  assert.deepEqual(d.wishlist.map((w) => w.fattoIl), [null, "2026-01-01"]);
  seguiSpesa(d, { id: "x", data: "2026-01-03" });
  assert.equal(d.wishlist[0].fattoIl, "2026-01-03");
  seguiSpesa(d, { id: "sconosciuto", data: "2026-01-03" });
  assert.equal(perTipo({ ...d.wishlist[0], tipo: "altro" }).txId, undefined, "cambiando tipo il legame cade");
});
