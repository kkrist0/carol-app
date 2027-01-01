import { MESI } from "../config/constants.js";
import { cents } from "./finance.js";
import { addMonthsMk, mkOf } from "./helpers.js";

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

/** Il mese da proporre per una busta nuova: il primo senza busta dopo l'ultima dell'anno che si guarda, poi i buchi, poi da oggi in avanti. */
export function meseDaInserire(payslips, jobs, anno, oggi) {
  const conBusta = new Set(payslips.map((p) => p.mese));
  const ultima = [...conBusta].filter((mk) => mk.startsWith(`${anno}-`)).sort().at(-1) || "";
  const attivi = (jobs.length ? jobs : [null]).flatMap((j) => mesiDaGenerare(j, anno, oggi)).filter((mk) => !conBusta.has(mk)).sort();
  let mese = attivi.find((mk) => mk > ultima) || attivi[0] || oggi.slice(0, 7);
  while (conBusta.has(mese)) mese = addMonthsMk(mese, 1);
  return mese;
}

const competenze = (p) => (p.lordo || 0) + (p.bonus || 0) + (p.straordinari || 0);
const mensilitaExtra = (p) => (p.tredicesima || 0) + (p.quattordicesima || 0);
/** La parte di 13ª e 14ª scritta al lordo, tra le competenze del mese. Più buste sommate la portano già calcolata. */
export const mensilitaAlLordo = (p) => p.alLordo ?? (p.mensilitaLorde ? mensilitaExtra(p) : 0);
/** Il lordo di una busta. 13ª e 14ª ci stanno solo se scritte al lordo; i rimborsi non sono retribuzione. */
export const lordoTotale = (p) => competenze(p) + mensilitaAlLordo(p);
/** Quanto arriva davvero: è l'unica cifra che l'app chiama «netto». */
export const nettoTotale = (p) => competenze(p) + mensilitaExtra(p) + (p.rimborsi || 0) - (p.trattenute || 0);
/** Quanto resta di 13ª e 14ª: quelle scritte al lordo pagano la loro parte di trattenute. */
export function mensilitaNette(p) {
  const lordo = lordoTotale(p);
  return mensilitaExtra(p) - (lordo > 0 ? mensilitaAlLordo(p) * Math.min(1, (p.trattenute || 0) / lordo) : 0);
}

/** Buoni pasto e benefit di un anno: fanno parte della retribuzione ma non arrivano sul conto. Null se non ce ne sono. */
export function oltreStipendio(jobs, payslips, anno) {
  const conBuoni = payslips.filter((p) => p.mese.startsWith(`${anno}-`) && p.buoniPasto > 0);
  const buoni = conBuoni.length ? {
    numero: conBuoni.reduce((s, p) => s + p.buoniPasto, 0),
    valore: cents(conBuoni.reduce((s, p) => s + p.buoniPasto * (p.valoreBuono || 0), 0)),
  } : null;
  const benefit = jobs.filter((j) => (j.assunzione || "") <= `${anno}-12-31` && (!j.fine || j.fine >= `${anno}-01-01`)).flatMap((job) => {
    const { importo = job.benefitAnnuo || 0, usato = 0 } = job.benefitAnni?.[anno] || {};
    return importo > 0 ? [{ job, nome: job.benefitNome || "Benefit", importo, usato, resta: cents(importo - usato) }] : [];
  });
  return buoni || benefit.length ? { buoni, benefit } : null;
}
