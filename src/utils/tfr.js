import { TFR_CONTRIBUTO, TFR_DIVISORE, TFR_RIVAL_BASE } from "../config/constants.js";
import { contrattiRecenti, contrattoDelMese, lordoTotale } from "./contratti.js";
import { cents } from "./finance.js";
import { addMonthsMk } from "./helpers.js";

// shortcut: senza l'indice ISTAT la rivalutazione stimata è il solo 1,5% fisso, tolta l'imposta del 17%; la corregge il fondo al 31/12 letto in busta
const RIVALUTAZIONE_NETTA = TFR_RIVAL_BASE * 0.83;

/** Un campo lasciato vuoto non è uno zero: lo zero si legge davvero, per esempio il fondo nel primo anno. */
export const scritto = (v) => v !== null && v !== undefined && v !== "";
const somma = (list, fn) => cents(list.reduce((s, x) => s + fn(x), 0));

export const quotaTfrAnnua = (retribuzione) => retribuzione / TFR_DIVISORE - retribuzione * TFR_CONTRIBUTO;

export const nelFondo = (job, mk) => Boolean(job?.fondoDal) && mk >= job.fondoDal.slice(0, 7);

/**
 * Quanto matura ogni mese. Dove c'è la quota dell'anno letta in busta vale quella: la differenza dalla lettura
 * precedente si divide fra i mesi stimati nel mezzo, così il totale torna sempre con la busta.
 */
function quoteMensili(mesi) {
  const quote = new Map();
  let anno = "";
  let letta = 0;
  let coda = [];
  for (const { mk, busta, corr, job } of mesi) {
    if (mk.slice(0, 4) !== anno) { anno = mk.slice(0, 4); letta = 0; coda = []; }
    const annua = busta?.ral > 0 ? busta.ral : busta ? (busta.lordo || 0) * 12 : job?.ral || 0;
    const stima = cents(quotaTfrAnnua(annua) / 12);
    const lettura = scritto(busta?.tfrAnno);
    const fissa = !lettura && (corr?.maturato > 0 ? corr.maturato : busta?.tfr > 0 ? busta.tfr : 0);
    const voce = { quota: fissa || stima, stimata: !fissa };
    quote.set(mk, voce);
    coda.push(voce);
    if (!lettura) continue;
    const stimati = coda.filter((v) => v.stimata);
    const resto = cents(busta.tfrAnno - letta - somma(coda.filter((v) => !v.stimata), (v) => v.quota));
    const peso = somma(stimati, (v) => v.quota);
    let avanzo = resto;
    stimati.forEach((v, i) => {
      v.quota = i === stimati.length - 1 ? avanzo : cents(peso > 0 ? (resto * v.quota) / peso : 0);
      avanzo = cents(avanzo - v.quota);
    });
    letta = busta.tfrAnno;
    coda = [];
  }
  return quote;
}

/** Il TFR rimasto in una azienda, mese per mese e anno per anno, fino alla liquidazione. */
function contoAzienda(mesi, quote, ricevuti) {
  // assunto prima della prima busta inserita: quei mesi si conoscono solo dal fondo al 31/12
  const buco = mesi[0]?.mk > (mesi[0]?.job?.assunzione || "9999").slice(0, 7);
  const perMese = new Map(mesi.map((m) => [m.mk, m]));
  // il fondo al 31/12 vale per tutto l'anno della busta: conta l'ultimo scritto
  const letture = new Map(mesi.filter((m) => scritto(m.busta?.tfrFondo)).map((m) => [m.mk.slice(0, 4), m.busta.tfrFondo]));
  const anni = [];
  const serie = [];
  let riga = null;
  let chiuso = null;

  for (const mk of [...new Set([...perMese.keys(), ...ricevuti.map((e) => e.mese)])].sort()) {
    const anno = mk.slice(0, 4);
    if (riga?.anno !== anno) {
      const letto = letture.get(anno);
      if (riga && !chiuso && letto !== undefined) {
        // quello che manca per arrivare alla cifra vera è la rivalutazione dell'anno prima…
        const differenza = cents(letto - riga.totale);
        if (buco && ![...letture.keys()].some((a) => a < anno)) {
          // …ma alla prima lettura sono i mesi che precedono le buste: c'erano già dall'inizio
          anni.forEach((r) => { r.inizio = cents(r.inizio + differenza); r.totale = cents(r.totale + differenza); });
          serie.forEach((x) => { x.totale = cents(x.totale + differenza); });
        } else {
          riga.rivalutazione = cents(riga.rivalutazione + differenza);
          riga.totale = letto;
          serie.at(-1).totale = letto;
        }
      }
      const inizio = chiuso ? 0 : letto ?? riga?.totale ?? 0;
      riga = { anno, inizio, quota: 0, rivalutazione: 0, uscite: 0, totale: inizio };
      anni.push(riga);
    }

    const mese = perMese.get(mk);
    if (mese && !chiuso) {
      const quota = nelFondo(mese.job, mk) ? 0 : quote.get(mk).quota;
      const rivalutazione = mese.corr?.maturato > 0
        ? mese.corr.rivalutazione || 0
        : cents((Math.min(riga.inizio, riga.totale) * RIVALUTAZIONE_NETTA) / 12);
      riga.quota = cents(riga.quota + quota);
      riga.rivalutazione = cents(riga.rivalutazione + rivalutazione);
      riga.totale = cents(riga.totale + quota + rivalutazione);
    }
    for (const evento of ricevuti.filter((e) => e.mese === mk)) {
      riga.uscite = cents(riga.uscite + evento.lordo);
      if (evento.tipo === "liquidazione") {
        const conguaglio = mesi.length ? cents(evento.lordo - riga.totale) : 0; // senza buste non c'era una stima
        riga.rivalutazione = cents(riga.rivalutazione + conguaglio);
        riga.totale = 0;
        chiuso = { ...evento, conguaglio };
      } else {
        riga.totale = cents(riga.totale - evento.lordo);
      }
    }
    serie.push({ mk, totale: riga.totale });
  }

  // mesi senza busta nel mezzo: li copre una quota dell'anno letta più avanti, e quelli del fondo li dice il fondo
  const mancanti = [];
  for (let mk = mesi[0]?.mk; !chiuso && mk < mesi.at(-1)?.mk; mk = addMonthsMk(mk, 1)) {
    const coperto = mesi.some((m) => m.mk > mk && m.mk.slice(0, 4) === mk.slice(0, 4) && scritto(m.busta?.tfrAnno));
    if (!perMese.has(mk) && !coperto && !nelFondo(mesi[0].job, mk)) mancanti.push(mk);
  }
  return { anni, serie, chiuso, mancanti, totale: riga?.totale || 0, incompleto: buco && !chiuso && !letture.size };
}

/** Anticipi e liquidazioni, comprese quelle scritte nelle vecchie correzioni del mese. */
function ricevutiTfr(voci, jobs, oggi) {
  return voci.flatMap((v) => {
    if (v.tipo === "anticipo" || v.tipo === "liquidazione") return [{ ...v, mese: v.data.slice(0, 7) }];
    if (v.tipo) return [];
    const delMese = contrattoDelMese(jobs, v.mese, oggi)?.id || "";
    // una volta non si indicava l'azienda: paga quella lasciata per ultima
    const lasciata = contrattiRecenti(jobs).find((j) => j.fine && j.fine.slice(0, 7) <= v.mese)?.id || delMese;
    return [["anticipo", delMese], ["liquidazione", lasciata]].filter(([k]) => v[k] > 0)
      .map(([tipo, jobId]) => ({ id: v.id, vecchia: true, tipo, jobId, mese: v.mese, data: `${v.mese}-01`, lordo: v[tipo], netto: null, note: v.note || "" }));
  }).sort((a, b) => a.data.localeCompare(b.data));
}

const letturaAl = (letture, mk) => letture.findLast((l) => l.data.slice(0, 7) <= mk);

/** La posizione nel fondo pensione: l'ultimo valore letto più i versamenti dei mesi che non comprende ancora. */
function contoFondo(contributi, letture, aziende) {
  const fra = (dopo, fino) => somma(contributi.filter((c) => c.mk > dopo && c.mk <= fino), (c) => c.totale);
  // chi ha aderito prima delle buste registrate qui: lo dice il totale versato
  const prima = letture[0];
  const pregresso = scritto(prima?.versato) ? Math.max(0, cents(prima.versato - fra("", prima.finoA))) : 0;
  const al = (mk) => {
    const l = letturaAl(letture, mk);
    return l ? cents(l.valore + fra(l.finoA, mk)) : cents(pregresso + fra("", mk));
  };
  const ultima = letture.at(-1) || null;
  if (!ultima) return { al, ultima, totale: al("9999-12"), inArrivo: fra("", "9999-12"), versato: null, rendimento: null, mancanti: [] };

  const base = letture.findLast((l) => scritto(l.versato));
  const noto = base || contributi.some((c) => c.mk <= ultima.finoA);
  const versato = noto ? cents((base?.versato || 0) + fra(base?.finoA || "", ultima.finoA)) : null;
  const mancanti = aziende.filter(({ job }) => job?.fondoDal).flatMap(({ job, mesi }) => {
    const conBusta = new Set(mesi.map((m) => m.mk));
    const fine = job.fine && job.fine.slice(0, 7) < ultima.finoA ? job.fine.slice(0, 7) : ultima.finoA;
    const out = [];
    for (let mk = [job.fondoDal, job.assunzione || ""].sort().at(-1).slice(0, 7); mk <= fine; mk = addMonthsMk(mk, 1)) {
      if (mk > (base?.finoA || "") && !conBusta.has(mk)) out.push(mk);
    }
    return out;
  });
  return {
    al, ultima, versato, mancanti,
    totale: al("9999-12"),
    inArrivo: fra(ultima.finoA, "9999-12"),
    rendimento: !noto || mancanti.length ? null : cents(ultima.valore - versato),
  };
}

/** Le mensilità extra si scrivono nette: al lordo si risale con il rapporto della stessa busta, al massimo il doppio (un conguaglio lo falserebbe). */
function daNettoALordo(busta) {
  if (busta.mensilitaLorde) return 1;
  const lordo = lordoTotale(busta);
  return lordo > 0 ? Math.min(2, lordo / Math.max(1, lordo - (busta.trattenute || 0))) : 1;
}

/** TFR di ogni azienda e fondo pensione. `oggi` è YYYY-MM-DD. */
export function calcolaTfr(data, oggi) {
  const jobs = contrattiRecenti(data.jobs || []);
  const noti = new Set(jobs.map((j) => j.id));
  const voci = data.tfrEntries || [];
  const correzioni = voci.filter((v) => !v.tipo);
  const gruppo = (id) => (noti.has(id) ? id : "");

  const mesiDi = new Map([...noti, ""].map((id) => [id, new Map()]));
  (data.payslips || []).forEach((p) => mesiDi.get(gruppo(p.jobId)).set(p.mese, { mk: p.mese, busta: p }));
  correzioni.forEach((corr) => {
    // la correzione segue la busta del suo mese; se sono due, quella del contratto più recente
    const id = [...mesiDi.keys()].find((k) => mesiDi.get(k).has(corr.mese)) ?? gruppo(contrattoDelMese(jobs, corr.mese, oggi)?.id);
    const mesi = mesiDi.get(id);
    if (mesi.has(corr.mese) || corr.maturato > 0) mesi.set(corr.mese, { ...mesi.get(corr.mese), mk: corr.mese, corr });
  });

  const ricevuti = ricevutiTfr(voci, jobs, oggi);
  const aziende = [...mesiDi].map(([id, mappa]) => {
    const job = jobs.find((j) => j.id === id) || null;
    const mesi = [...mappa.values()].map((m) => ({ ...m, job })).sort((a, b) => a.mk.localeCompare(b.mk));
    const quote = quoteMensili(mesi);
    const suoi = ricevuti.filter((e) => gruppo(e.jobId) === id);
    const conto = contoAzienda(mesi, quote, suoi);
    const stato = conto.chiuso ? "chiuso" : job?.fine && job.fine < oggi ? "finito" : "corso";
    return { id, job, mesi, quote, ricevuti: suoi, ...conto, stato };
  });

  const contributi = aziende.flatMap(({ id, job, mesi, quote }) => mesi.filter((m) => nelFondo(job, m.mk)).map(({ mk, busta }) => {
    const base = busta ? (busta.lordo || 0) + ((busta.tredicesima || 0) + (busta.quattordicesima || 0)) * daNettoALordo(busta) : 0;
    const quota = (k) => (scritto(busta?.[k]) ? busta[k] : cents((base * (job[k] || 0)) / 100));
    const c = { mk, jobId: id, tfr: quote.get(mk).quota, mio: quota("fondoMio"), azienda: quota("fondoAzienda") };
    return { ...c, totale: cents(c.tfr + c.mio + c.azienda) };
  })).sort((a, b) => a.mk.localeCompare(b.mk));
  const letture = voci.filter((v) => v.tipo === "valore").sort((a, b) => a.data.localeCompare(b.data));
  const fondo = letture.length || jobs.some((j) => j.fondoDal) ? { contributi, letture, ...contoFondo(contributi, letture, aziende) } : null;

  const mesi = [...new Set([...aziende.flatMap((a) => a.serie.map((x) => x.mk)), ...letture.map((l) => l.data.slice(0, 7))])].sort();
  const serie = mesi.map((mk) => {
    const azienda = somma(aziende, (a) => a.serie.findLast((x) => x.mk <= mk)?.totale || 0);
    const pensione = fondo ? fondo.al(mk) : 0;
    return { mk, azienda, fondo: pensione, totale: cents(azienda + pensione), maturato: somma(aziende, (a) => a.quote.get(mk)?.quota || 0) };
  });

  return {
    aziende, fondo, serie,
    inAzienda: somma(aziende, (a) => a.totale),
    totale: serie.at(-1)?.totale || 0,
    ricevuti,
  };
}

/** Quello che la busta dovrebbe riportare: lo si propone nei campi vuoti. */
export function stimaBusta(data, busta, oggi) {
  const altre = (data.payslips || []).filter((p) => p.id !== busta.id);
  const senza = { ...busta, tfrFondo: null, tfrAnno: null, fondoMio: null, fondoAzienda: null };
  const { aziende, fondo } = calcolaTfr({ ...data, payslips: [...altre, senza] }, oggi);
  const anno = busta.mese.slice(0, 4);
  const azienda = aziende.find((a) => a.id === busta.jobId) || aziende.at(-1); // l'ultimo raccoglie le buste senza contratto
  return {
    fondo: azienda.anni.find((r) => r.anno === anno)?.inizio ?? 0,
    anno: somma([...azienda.quote].filter(([mk]) => mk.startsWith(anno) && mk <= busta.mese), ([, v]) => v.quota),
    contributi: fondo?.contributi.find((c) => c.mk === busta.mese && c.jobId === azienda.id) || null,
  };
}

/**
 * Fino a che mese arrivano i versamenti compresi in un nuovo valore del fondo. Il sito mostra solo il totale:
 * si sceglie il trimestre i cui versamenti attesi spiegano meglio il salto dall'ultima lettura.
 */
export function versamentiCompresi({ contributi, letture }, valore, data) {
  const mese = data.slice(0, 7);
  const prima = letture.findLast((l) => l.data < data) || null;
  const attesi = [];
  // un mese senza busta vale quanto l'ultimo conosciuto: altrimenti sembrerebbe non ancora versato
  const mensile = contributi.at(-1)?.totale || 0;
  for (let mk = prima ? addMonthsMk(prima.finoA, 1) : addMonthsMk(mese, -3); mk < mese; mk = addMonthsMk(mk, 1)) {
    const suoi = contributi.filter((c) => c.mk === mk);
    attesi.push({ mk, totale: suoi.length ? somma(suoi, (c) => c.totale) : mensile });
  }
  // un trimestre si versa dopo che è finito: quello in corso non può esserci
  const trimestri = attesi.map((a) => a.mk).filter((mk) => Number(mk.slice(5)) % 3 === 0);
  if (!prima) return { finoA: trimestri.at(-1), salto: null, atteso: null };
  const attesoA = (fino) => somma(attesi.filter((a) => a.mk <= fino), (a) => a.totale);
  const salto = cents(valore - prima.valore);
  const finoA = !contributi.length && salto > 0
    ? trimestri.at(-1) || prima.finoA
    : [prima.finoA, ...trimestri].reduce((a, b) => (Math.abs(salto - attesoA(b)) < Math.abs(salto - attesoA(a)) ? b : a));
  return { finoA, salto, atteso: attesoA(finoA) };
}
