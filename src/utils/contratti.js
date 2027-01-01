import { MESI } from "../config/constants.js";
import { mkOf } from "./helpers.js";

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
