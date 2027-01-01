import { MESI } from "../config/constants.js";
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

/** Il lordo di una busta. Tredicesima e quattordicesima si scrivono nette e i rimborsi non sono retribuzione: restano fuori. */
export const lordoTotale = (p) => (p.lordo || 0) + (p.bonus || 0) + (p.straordinari || 0);
/** Quanto arriva davvero: è l'unica cifra che l'app chiama «netto». */
export const nettoTotale = (p) => lordoTotale(p) + (p.tredicesima || 0) + (p.quattordicesima || 0) + (p.rimborsi || 0) - (p.trattenute || 0);
