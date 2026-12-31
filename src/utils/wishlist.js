import { cents } from "./finance.js";
import { tripStatus } from "./helpers.js";

/** I tipi della Wishlist: `nome` nei filtri, `uno` sulla singola voce, `campi` quelli che non valgono per tutti. */
export const TIPI = {
  acquisto: { nome: "Acquisti", uno: "Acquisto", campi: ["link"] },
  luogo: { nome: "Viaggi", uno: "Viaggio", campi: ["paese", "citta", "lat", "lon", "tripId"] },
  video: { nome: "Film/Serie TV", uno: "Film o serie TV", campi: ["formato", "anno", "link", "foto"] },
  libro: { nome: "Libri", uno: "Libro", campi: ["autore", "anno", "link", "foto"] },
  altro: { nome: "Altro", uno: "Altro", campi: ["link", "foto"] },
};

const CAMPI_DI_TIPO = Object.values(TIPI).flatMap((t) => t.campi);

/** Toglie i campi che il tipo non prevede. */
export function perTipo(w) {
  const suoi = TIPI[w.tipo].campi;
  return Object.fromEntries(Object.entries(w).filter(([k]) => suoi.includes(k) || !CAMPI_DI_TIPO.includes(k)));
}

/** Sospeso, prenotato, corso o fatto. Per un luogo decidono le date del viaggio: non si salva, così le segue sempre. */
export function statoDi(w, trips) {
  if (w.fattoIl) return { stato: "fatto", il: w.fattoIl };
  const trip = w.tripId && trips.find((t) => t.id === w.tripId);
  if (!trip) return { stato: "sospeso" };
  const quando = tripStatus(trip);
  if (quando === "passato") return { stato: "fatto", il: trip.ritorno, trip };
  return { stato: quando === "corso" ? "corso" : "prenotato", trip };
}

const PESO = { alta: 0, media: 1, bassa: 2 };

export function dividiWishlist(list, trips) {
  const voci = list.map((w) => ({ w, ...statoDi(w, trips) }));
  const sospesi = voci.filter((v) => v.stato === "sospeso").sort((a, b) => (PESO[a.w.priorita] ?? 1) - (PESO[b.w.priorita] ?? 1));
  const prenotati = voci.filter((v) => v.trip && v.stato !== "fatto").sort((a, b) => a.trip.partenza.localeCompare(b.trip.partenza));
  return {
    aperti: [...prenotati, ...sospesi],
    fatti: voci.filter((v) => v.stato === "fatto").sort((a, b) => b.il.localeCompare(a.il)),
    prenotati: prenotati.length,
    sospesi: sospesi.length,
    totale: cents(sospesi.reduce((s, v) => s + (v.w.costo || 0), 0)),
  };
}

/** Risultati di TMDB (search/multi) nei campi della Wishlist. L'anno è testo: il database lo restituisce così. */
export const daTmdb = (results = []) => results
  .filter((r) => r.media_type === "movie" || r.media_type === "tv")
  .map((r) => ({
    chiave: `${r.media_type}/${r.id}`,
    nome: r.title || r.name || "",
    formato: r.media_type === "movie" ? "film" : "serie",
    anno: (r.release_date || r.first_air_date || "").slice(0, 4),
    foto: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : "",
    link: `https://www.themoviedb.org/${r.media_type}/${r.id}`,
  }));

/** Risultati di Open Library. Il titolo dell'opera è spesso quello originale: se c'è un'edizione italiana vale quella. */
export function daOpenLibrary(docs = []) {
  const visti = new Set();
  return docs.map((d) => {
    const edizione = d.editions?.docs?.[0];
    const ita = edizione?.language?.includes("ita") ? edizione : null;
    const cover = ita?.cover_i || d.cover_i;
    return {
      chiave: d.key,
      nome: (ita?.title || d.title || "").replace(/\.$/, ""),
      autore: d.author_name?.[0] || "",
      anno: d.first_publish_year ? String(d.first_publish_year) : "",
      foto: cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg` : "",
      link: `https://openlibrary.org${d.key}`,
    };
  }).filter((r) => {
    const doppio = `${r.nome}|${r.autore}`.toLowerCase();
    return !visti.has(doppio) && visti.add(doppio);
  });
}
