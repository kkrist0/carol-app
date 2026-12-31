import { daOpenLibrary, daTmdb } from "../utils/wishlist";

// come il token di Logo.dev finisce nel codice pubblico: è di sola lettura
const TMDB_TOKEN = (import.meta.env.VITE_TMDB_TOKEN || "").trim();

async function leggi(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`Ricerca non riuscita (${response.status})`);
  return response.json();
}

async function cercaVideo(q, signal) {
  const params = new URLSearchParams({ query: q, language: "it-IT", include_adult: "false" });
  const { results } = await leggi(`https://api.themoviedb.org/3/search/multi?${params}`, { signal, headers: { Authorization: `Bearer ${TMDB_TOKEN}` } });
  return daTmdb(results).slice(0, 8);
}

async function cercaLibri(q, signal) {
  const params = new URLSearchParams({
    q, lang: "it", limit: "8",
    fields: "key,title,author_name,first_publish_year,cover_i,editions,editions.title,editions.language,editions.cover_i",
  });
  const { docs } = await leggi(`https://openlibrary.org/search.json?${params}`, { signal });
  return daOpenLibrary(docs);
}

/** Ricerche per tipo. `attesa`: Open Library accetta una richiesta al secondo. Senza token TMDB i film si scrivono a mano. */
export const RICERCHE = {
  ...(TMDB_TOKEN ? { video: { cerca: cercaVideo, attesa: 450 } } : {}),
  libro: { cerca: cercaLibri, attesa: 1000 },
};
