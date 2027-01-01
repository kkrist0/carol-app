import { useMemo } from "react";
import { MESI } from "../config/constants.js";
import { contrattiRecenti, lordoTotale, mensilitaAlLordo, mensilitaNette, nettoTotale, oltreStipendio } from "../utils/contratti.js";
import { cents } from "../utils/finance.js";
import { labelMkShort, mkOf, todayISO } from "../utils/helpers.js";
import { calcolaTfr } from "../utils/tfr.js";

const IMPORTI = ["lordo", "bonus", "straordinari", "rimborsi", "tredicesima", "quattordicesima", "trattenute"];
/** Le buste di uno stesso mese (cambio di azienda) sommate in una. Vale anche per un anno intero. */
export function unisci(buste) {
  if (!buste.length) return null;
  const somma = (fn) => cents(buste.reduce((s, b) => s + fn(b), 0));
  return { ...Object.fromEntries(IMPORTI.map((k) => [k, somma((b) => b[k] || 0)])), alLordo: somma(mensilitaAlLordo), mensilitaNette: somma(mensilitaNette) };
}

/** Netto dell'anno contro il precedente, solo sui mesi che hanno entrambi: un anno a metà non è un calo. */
export function confrontoAnnuo(payslips, anno) {
  const perMese = (year) => payslips.filter((p) => p.mese.startsWith(`${year}-`))
    .reduce((map, p) => map.set(p.mese.slice(5), (map.get(p.mese.slice(5)) || 0) + nettoTotale(p)), new Map());
  const questo = perMese(anno);
  const prima = perMese(anno - 1);
  const comuni = [...questo.keys()].filter((m) => prima.has(m));
  const somma = (map) => comuni.reduce((s, m) => s + map.get(m), 0);
  const precedente = somma(prima);
  return precedente ? { mesi: comuni.length, precedente, crescita: ((somma(questo) - precedente) / precedente) * 100 } : null;
}

/** Le colonne del grafico. Le trattenute stanno su stipendio, bonus e straordinari; su tutto solo se li superano, come in una busta di chiusura. */
export function colonne(b) {
  if (!b) return { netto: 0, extra: 0, tasse: 0 };
  const lordo = lordoTotale(b);
  const totale = nettoTotale(b) + b.trattenute;
  const su = b.trattenute > lordo ? totale : lordo;
  const netto = su > 0 ? cents(b.lordo - (b.lordo / su) * b.trattenute) : 0;
  return { netto, extra: cents(totale - b.trattenute - netto), tasse: b.trattenute };
}

export function useCarrieraStats(data, anno) {
  return useMemo(() => {
    const oggi = todayISO();
    const jobs = contrattiRecenti(data.jobs || []);
    const payslips = [...(data.payslips || [])].sort((a, b) => a.mese.localeCompare(b.mese));
    const jobById = Object.fromEntries(jobs.map((j) => [j.id, j]));

    const mesiAnno = MESI.map((mese, m) => {
      const mk = mkOf(anno, m);
      const buste = payslips.filter((x) => x.mese === mk);
      return { mk, mese, buste, busta: unisci(buste), futuro: mk > oggi.slice(0, 7) };
    });
    const registrati = mesiAnno.filter((m) => m.busta).length;
    const totale = unisci(mesiAnno.flatMap((m) => m.buste)); // null se l'anno non ha buste
    const perAnno = [...new Set(payslips.map((b) => b.mese.slice(0, 4)))]
      .map((y) => ({ anno: y, totale: unisci(payslips.filter((b) => b.mese.startsWith(y))) }));

    const tfr = calcolaTfr(data, oggi);
    const tfrSerie = tfr.serie.map((t) => ({ ...t, mese: labelMkShort(t.mk) }));

    return { jobs, jobById, payslips, mesiAnno, registrati, totale, perAnno, confronto: confrontoAnnuo(payslips, anno), oltre: oltreStipendio(jobs, payslips, anno), tfr, tfrSerie, tfrTotale: tfr.totale };
  }, [data, anno]);
}
