import { useMemo } from "react";
import { countryRegion, kmDaCasa } from "../services/geo";
import { dayCount, primoNetto, tripStatus } from "../utils/helpers";

export function useTripStats(trips, expenses, casa) {
  return useMemo(() => {
    const speseByTrip = {};
    expenses.forEach((e) => { speseByTrip[e.tripId] = (speseByTrip[e.tripId] || 0) + e.importo; });
    // le statistiche raccontano i viaggi fatti: quelli prenotati non sono ancora chilometri né giorni
    const fatti = trips.filter((t) => tripStatus(t) !== "futuro");
    const paesi = new Set(), citta = new Set(), continenti = new Set();
    let giorni = 0, km = 0;
    const perPaese = {}, perAnno = {}, perMese = {};
    fatti.forEach((t) => {
      if (t.paese) { paesi.add(t.paese); const r = countryRegion(t.paese); if (r) continenti.add(r); }
      if (t.citta) citta.add(t.citta + "·" + t.paese);
      giorni += dayCount(t.partenza, t.ritorno);
      km += (kmDaCasa(casa, t) || 0) * 2;
      if (t.paese) { const p = perPaese[t.paese] || (perPaese[t.paese] = { n: 0, spesa: 0, ultima: "", citta: new Set() }); p.n++; p.spesa += speseByTrip[t.id] || 0; if (t.partenza > p.ultima) p.ultima = t.partenza; if (t.citta) p.citta.add(t.citta); }
      if (t.partenza) { const y = t.partenza.slice(0, 4), m = +t.partenza.slice(5, 7) - 1; perAnno[y] = (perAnno[y] || 0) + 1; perMese[m] = (perMese[m] || 0) + 1; }
    });
    const spesaTot = Object.values(speseByTrip).reduce((s, v) => s + v, 0);
    const cittaCount = {};
    fatti.forEach((t) => { if (t.citta) cittaCount[t.citta] = (cittaCount[t.citta] || 0) + 1; });
    const idFatti = new Set(fatti.map((t) => t.id));
    const speseFatte = expenses.filter((e) => idFatti.has(e.tripId));
    const nVoli = speseFatte.filter((expense) => expense.sottocategoria?.trim().toLowerCase() === "volo").length;
    const nHotel = speseFatte.filter((expense) => expense.sottocategoria?.trim().toLowerCase() === "hotel").length;
    const spesaFatti = fatti.reduce((s, t) => s + (speseByTrip[t.id] || 0), 0);
    return {
      fatti, speseFatte, speseByTrip, spesaTot, paesi: paesi.size, citta: citta.size, continenti: continenti.size,
      giorni, km, perPaese, nViaggi: fatti.length,
      mediaViaggio: fatti.length ? spesaFatti / fatti.length : 0,
      mediaGiorno: giorni ? spesaFatti / giorni : 0,
      topPaese: primoNetto(Object.fromEntries(Object.entries(perPaese).map(([k, p]) => [k, p.n]))), topCitta: primoNetto(cittaCount),
      topAnno: primoNetto(perAnno),
      topMese: primoNetto(perMese),
      nVoli, nHotel,
    };
  }, [trips, expenses, casa]);
}