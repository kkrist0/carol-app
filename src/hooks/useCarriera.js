import { useMemo } from "react";
import { MESI } from "../config/constants.js";
import { contrattiRecenti } from "../utils/contratti.js";
import { cents } from "../utils/finance.js";
import { labelMkShort, mkOf, todayISO } from "../utils/helpers.js";
import { calcolaTfr } from "../utils/tfr.js";

export const nettoTotale = (p) => (p.lordo || 0) + (p.bonus || 0) + (p.straordinari || 0) + (p.rimborsi || 0) + (p.tredicesima || 0) + (p.quattordicesima || 0) - (p.trattenute || 0);

const IMPORTI = ["lordo", "netto", "bonus", "straordinari", "rimborsi", "tredicesima", "quattordicesima", "trattenute"];
/** Le buste di uno stesso mese (cambio di azienda) sommate in una. */
const unisci = (buste) => (buste.length ? Object.fromEntries(IMPORTI.map((k) => [k, cents(buste.reduce((s, b) => s + (b[k] || 0), 0))])) : null);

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

export function useCarrieraStats(data, anno) {
  return useMemo(() => {
    const jobs = contrattiRecenti(data.jobs || []);
    const payslips = [...(data.payslips || [])].sort((a, b) => a.mese.localeCompare(b.mese));
    const jobById = Object.fromEntries(jobs.map((j) => [j.id, j]));

    /* --- serie mensile dell'anno scelto --- */
    const mesiAnno = MESI.map((label, m) => {
      const mk = mkOf(anno, m);
      const buste = payslips.filter((x) => x.mese === mk);
      const p = unisci(buste);
      return {
        mk, mese: label,
        Lordo: p ? Math.round((p.lordo || 0) * 100) / 100 : 0,
        Netto: p ? Math.round(nettoTotale(p) * 100) / 100 : 0,
        Base: p ? Math.round((p.netto || 0) * 100) / 100 : 0,
        Extra: p ? Math.round((nettoTotale(p) - (p.netto || 0)) * 100) / 100 : 0,
        busta: p,
        buste,
        futuro: anno === new Date().getFullYear() && m > new Date().getMonth(),
      };
    });
    const conDati = mesiAnno.filter((x) => x.busta);
    const totLordo = conDati.reduce((s, x) => s + x.Lordo, 0);
    const totNetto = conDati.reduce((s, x) => s + x.Netto, 0);
    const mediaNetto = conDati.length ? totNetto / conDati.length : 0;
    const mediaLordo = conDati.length ? totLordo / conDati.length : 0;
    /* extra e prelievo fiscale stimato (lordo meno netto base) */
    const bustePeriodo = conDati.map((x) => x.busta);
    const totBonus = bustePeriodo.reduce((s, b) => s + (b.bonus || 0), 0);
    const mesiConBonus = bustePeriodo.filter((b) => b.bonus > 0).length;
    const mediaBonus = mesiConBonus ? totBonus / mesiConBonus : 0;
    const totStraordinari = bustePeriodo.reduce((s, b) => s + (b.straordinari || 0), 0);
    const totRimborsi = bustePeriodo.reduce((s, b) => s + (b.rimborsi || 0), 0);
    const totTrattenute = bustePeriodo.reduce((s, b) => s + (b.trattenute || 0), 0);
    const nettoBase = bustePeriodo.reduce((s, b) => s + (b.netto || 0), 0);
    const tasseStimate = Math.max(0, totLordo - nettoBase);
    const aliquota = totLordo > 0 ? (tasseStimate / totLordo) * 100 : 0;

    /* --- confronto anno per anno --- */
    const perAnno = {};
    payslips.forEach((p) => {
      const y = p.mese.slice(0, 4);
      const a = (perAnno[y] = perAnno[y] || { anno: y, Lordo: 0, Netto: 0, mesi: new Set() });
      a.Lordo += p.lordo || 0; a.Netto += nettoTotale(p); a.mesi.add(p.mese);
    });
    const anni = Object.values(perAnno)
      .map((a) => ({ ...a, Lordo: Math.round(a.Lordo * 100) / 100, Netto: Math.round(a.Netto * 100) / 100, mediaNetto: a.Netto / a.mesi.size }))
      .sort((a, b) => a.anno.localeCompare(b.anno));
    const confronto = confrontoAnnuo(payslips, anno);

    const tfr = calcolaTfr(data, todayISO());
    const tfrSerie = tfr.serie.map((t) => ({ ...t, mese: labelMkShort(t.mk) }));
    const tfrMaturatoAnno = cents(tfrSerie.filter((t) => t.mk.startsWith(`${anno}-`)).reduce((s, t) => s + t.maturato, 0));

    const anniDisponibili = [...new Set([...payslips.map((p) => +p.mese.slice(0, 4)), new Date().getFullYear()])].sort((a, b) => b - a);
    return { jobs, jobById, payslips, mesiAnno, conDati, totLordo, totNetto, mediaNetto, mediaLordo, totBonus, mediaBonus, totStraordinari, totRimborsi, totTrattenute, tasseStimate, aliquota, anni, confronto, tfr, tfrSerie, tfrTotale: tfr.totale, tfrMaturatoAnno, anniDisponibili };
  }, [data, anno]);
};
