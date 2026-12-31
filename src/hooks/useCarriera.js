import { useMemo } from "react";
import { MESI, TFR_CONTRIBUTO, TFR_DIVISORE, TFR_RIVAL_BASE } from "../config/constants.js";
import { labelMkShort, mkOf } from "../utils/helpers.js";

const tfrMensile = (lordoAnnuo) => (lordoAnnuo / TFR_DIVISORE - lordoAnnuo * TFR_CONTRIBUTO) / 12;
export const nettoTotale = (p) => (p.lordo || 0) + (p.bonus || 0) + (p.straordinari || 0) + (p.rimborsi || 0) + (p.tredicesima || 0) + (p.quattordicesima || 0) - (p.trattenute || 0);
export const quotaTfrAnnua = (ral) => ral / TFR_DIVISORE - ral * TFR_CONTRIBUTO;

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

/** Dal contratto più recente al più vecchio. */
export const contrattiRecenti = (jobs) => [...jobs].sort((a, b) => (b.assunzione || "").localeCompare(a.assunzione || ""));

// se nel periodo ne risultano più d'uno (manca una data di fine) vale l'ultimo iniziato
const attivoTra = (jobs, da, a) => contrattiRecenti(jobs).find((j) => (j.assunzione || "") <= a && (!j.fine || j.fine >= da)) || null;

export const contrattoInCorso = (jobs, oggi) => attivoTra(jobs, oggi, oggi);

/** Il contratto da proporre per la busta paga di un mese (YYYY-MM). */
export const contrattoDelMese = (jobs, mk, oggi) =>
  attivoTra(jobs, `${mk}-01`, `${mk}-31`) || contrattoInCorso(jobs, oggi) || contrattiRecenti(jobs)[0] || null;

/** I mesi dell'anno in cui il contratto è attivo, fino a quello in corso (`oggi` è YYYY-MM-DD). */
export const mesiDaGenerare = (job, anno, oggi) => MESI.map((_, m) => mkOf(anno, m)).filter((mk) => (
  mk <= oggi.slice(0, 7) && mk >= (job?.assunzione || "").slice(0, 7) && (!job?.fine || mk <= job.fine.slice(0, 7))
));

export function useCarrieraStats(data, anno) {
  return useMemo(() => {
    const jobs = contrattiRecenti(data.jobs || []);
    const payslips = [...(data.payslips || [])].sort((a, b) => a.mese.localeCompare(b.mese));
    const tfrManuali = data.tfrEntries || [];
    const jobById = Object.fromEntries(jobs.map((j) => [j.id, j]));
    const annoStr = String(anno);

    /* --- serie mensile dell'anno scelto --- */
    const mesiAnno = MESI.map((label, m) => {
      const mk = mkOf(anno, m);
      const p = payslips.find((x) => x.mese === mk);
      return {
        mk, mese: label,
        Lordo: p ? Math.round((p.lordo || 0) * 100) / 100 : 0,
        Netto: p ? Math.round(nettoTotale(p) * 100) / 100 : 0,
        Base: p ? Math.round((p.netto || 0) * 100) / 100 : 0,
        Extra: p ? Math.round((nettoTotale(p) - (p.netto || 0)) * 100) / 100 : 0,
        busta: p || null,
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
      const a = (perAnno[y] = perAnno[y] || { anno: y, Lordo: 0, Netto: 0, mesi: 0 });
      a.Lordo += p.lordo || 0; a.Netto += nettoTotale(p); a.mesi++;
    });
    const anni = Object.values(perAnno)
      .map((a) => ({ ...a, Lordo: Math.round(a.Lordo * 100) / 100, Netto: Math.round(a.Netto * 100) / 100, mediaNetto: a.Netto / a.mesi }))
      .sort((a, b) => a.anno.localeCompare(b.anno));
    const confronto = confrontoAnnuo(payslips, anno);

    /* --- TFR: calcolato dalle buste paga, con override manuali --- */
    const tuttiMesi = [...new Set([...payslips.map((p) => p.mese), ...tfrManuali.map((t) => t.mese)])].sort();
    const tfrSerie = [];
    let cumulato = 0;
    tuttiMesi.forEach((mk) => {
      const manuale = tfrManuali.find((t) => t.mese === mk);
      const p = payslips.find((x) => x.mese === mk);
      const job = p ? jobById[p.jobId] : jobs[0];
      const baseAnnua = p?.ral > 0 ? p.ral : p ? (p.lordo || 0) * 12 : job?.ral || 0;
      const maturato = manuale?.manuale ? manuale.maturato
        : p?.tfr > 0 ? p.tfr                                   // valore scritto nella busta paga
        : Math.round(tfrMensile(baseAnnua) * 100) / 100;
      const riv = manuale?.rivalutazione ?? Math.round((cumulato * (TFR_RIVAL_BASE / 12)) * 100) / 100;
      const anticipo = manuale?.anticipo || 0;
      const liquidazione = manuale?.liquidazione || 0;
      cumulato = cumulato + maturato + riv - anticipo - liquidazione;
      tfrSerie.push({ mk, mese: labelMkShort(mk), maturato, rivalutazione: riv, anticipo, liquidazione, totale: Math.round(cumulato * 100) / 100, manuale: !!manuale?.manuale });
    });
    const tfrTotale = cumulato;
    const tfrAnno = tfrSerie.filter((t) => t.mk.startsWith(annoStr));
    const tfrMaturatoAnno = Math.round(tfrAnno.reduce((s, t) => s + t.maturato, 0) * 100) / 100;
    const tfrAnticipi = tfrSerie.reduce((s, t) => s + t.anticipo + t.liquidazione, 0);

    /* stima a fine anno in corso, sulla base della media mensile */
    const mediaTfrMese = tfrSerie.length ? tfrSerie.slice(-12).reduce((s, t) => s + t.maturato, 0) / Math.min(12, tfrSerie.length) : 0;
    const proiezione = Array.from({ length: 5 }, (_, i) => {
      const y = new Date().getFullYear() + i;
      return { anno: String(y), Stimato: Math.round(tfrTotale + mediaTfrMese * 12 * i * (1 + TFR_RIVAL_BASE) ) };
    });

    const anniDisponibili = [...new Set([...payslips.map((p) => +p.mese.slice(0, 4)), new Date().getFullYear()])].sort((a, b) => b - a);
    return { jobs, jobById, payslips, mesiAnno, conDati, totLordo, totNetto, mediaNetto, mediaLordo, totBonus, mediaBonus, totStraordinari, totRimborsi, totTrattenute, tasseStimate, aliquota, anni, confronto, tfrSerie, tfrTotale, tfrMaturatoAnno, tfrAnticipi, mediaTfrMese, proiezione, anniDisponibili, tfrAnno };
  }, [data, anno]);
};
