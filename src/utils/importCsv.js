import { CATEGORY_GROUPS, metodiEntrata, metodiSpesa, PALETTE } from "../config/constants.js";
import { balancesAt, cents } from "./finance.js";
import { getCategoryGroups, getTxGroup, uid } from "./helpers.js";

/** Colonne del CSV dei movimenti, le stesse per l'esportazione e l'importazione. */
export const CSV_COLUMNS = ["Data", "Tipo", "Categoria", "Conto", "Importo", "Metodo", "Note", "Tag", "Conto destinazione"];
const REQUIRED = CSV_COLUMNS.slice(0, 5);
const TIPI = { spesa: "spesa", uscita: "spesa", entrata: "entrata", trasferimento: "trasferimento" };

/** La colonna Categoria dell'esportazione: per le spese nome e gruppo, per esempio "Alimentari Needs". */
export function categoriaCsv(tx, catById) {
  const nome = catById[tx.categoria]?.nome;
  const gruppo = getTxGroup(tx, catById);
  return nome && gruppo && gruppo !== "Entrate" ? `${nome} ${gruppo}` : nome || "";
}

/** Per confrontare nomi: maiuscole, accenti e spazi non contano. */
const norm = (text) => String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** UTF-8, oppure Windows-1252: è il CSV normale di Excel in italiano. */
export function decodeCsv(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function parseRows(text, separator) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !field) quoted = true;
    else if (c === separator) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, field]);
      row = []; field = "";
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

function parseDate(text) {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  let y, month, day;
  if (m) [, y, month, day] = m.map(Number);
  else {
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(text);
    if (!m) return null;
    [, day, month, y] = m.map(Number);
    if (m[3].length === 2) y += y < 70 ? 2000 : 1900;
  }
  const date = new Date(y, month - 1, day);
  if (y < 1970 || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Importo positivo: il verso lo decide il tipo. "1.234" vale milleduecentotrentaquattro, "1,234" uno virgola. */
function parseAmount(text) {
  let v = text.replace(/€|eur|\s|'/gi, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(,\d{3})+\.\d+$/.test(v) || /^[1-9]\d{0,2}(,\d{3}){2,}$/.test(v)) v = v.replace(/,/g, "");
  else if (/^\d+,\d+$/.test(v)) v = v.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  const amount = cents(Number(v));
  return amount > 0 ? amount : null;
}

/** Legge il file: righe valide e, a parte, quelle scartate con il motivo. */
export function readMovimenti(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const header = clean.split(/\r?\n/, 1)[0];
  if (!header.trim()) throw new Error("Il file è vuoto o non ha la riga con i nomi delle colonne.");
  const separator = [";", ",", "\t"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const [names, ...rows] = parseRows(clean, separator);
  const at = Object.fromEntries(CSV_COLUMNS.map((column) => [column, names.findIndex((n) => norm(n) === norm(column))]));
  const missing = REQUIRED.filter((column) => at[column] < 0);
  if (missing.length) throw new Error(`Nel file mancano le colonne: ${missing.join(", ")}.`);

  const righe = [], errori = [];
  rows.forEach((row, index) => {
    if (row.every((value) => !value.trim())) return;
    // il numero è quello che si vede nel foglio: l'intestazione è la riga 1
    const riga = index + 2;
    const get = (column) => (row[at[column]] || "").trim();
    const data = parseDate(get("Data"));
    const tipo = TIPI[norm(get("Tipo"))];
    const importo = parseAmount(get("Importo"));
    const transfer = tipo === "trasferimento";
    const motivo = !data ? `data non valida "${get("Data")}"`
      : !tipo ? `tipo non riconosciuto "${get("Tipo")}" (usa spesa, entrata o trasferimento)`
      : !importo ? `importo non valido "${get("Importo")}" (serve un numero maggiore di zero)`
      : !get("Conto") ? "conto mancante"
      : transfer && !get("Conto destinazione") ? "conto destinazione mancante"
      : !transfer && !get("Categoria") ? "categoria mancante"
      : "";
    if (motivo) { errori.push({ riga, motivo }); return; }
    righe.push({
      riga, data, tipo, importo,
      categoria: transfer ? "" : get("Categoria"),
      conto: get("Conto"),
      metodo: get("Metodo"),
      note: get("Note"),
      tags: get("Tag").split(/[|,]/).map((t) => t.trim()).filter(Boolean),
      contoDest: transfer ? get("Conto destinazione") : "",
    });
  });
  return { righe, errori };
}

const categoryKey = (riga) => `${riga.tipo}:${norm(riga.categoria)}`;

/**
 * La categoria dell'app che corrisponde al nome nel file, che può finire con il gruppo ("Alimentari Needs").
 * Il nome intero ha la precedenza; il gruppo resta vuoto quando bisogna sceglierlo a mano.
 */
function leggiCategoria({ tipo, categoria }, categories) {
  const entrata = tipo === "entrata";
  // come nel modulo del movimento: le entrate vedono le categorie "Entrate", le spese le altre
  const cerca = (nome) => categories.find((c) => norm(c.nome) === norm(nome) && getCategoryGroups(c).includes("Entrate") === entrata);
  const intera = cerca(categoria);
  if (intera) {
    const groups = entrata ? ["Entrate"] : getCategoryGroups(intera);
    return { match: intera, gruppo: groups.length === 1 ? groups[0] : "", nomeNuovo: categoria };
  }
  const [, base, suffisso] = /^(.+?)\s+(\S+)$/.exec(categoria) || [];
  const gruppo = !entrata && CATEGORY_GROUPS.find((g) => g !== "Entrate" && norm(g) === norm(suffisso));
  if (!gruppo) return { nomeNuovo: categoria };
  const match = cerca(base);
  // se la categoria c'è già ma non in quel gruppo, una nuova tiene il nome del file per non sdoppiarla
  if (!match) return { nomeNuovo: base };
  return getCategoryGroups(match).includes(gruppo) ? { match, gruppo, nomeNuovo: categoria } : { nomeNuovo: categoria };
}

/** Le voci del file da abbinare a quelle dell'app, con la proposta quando il nome coincide. */
export function vociDaAbbinare(righe, data) {
  const categorie = new Map(), conti = new Map();
  const account = (nome) => {
    const key = norm(nome);
    if (!conti.has(key)) {
      conti.set(key, { key, nome, n: 0, spesa: false, entrata: false, proposta: data.accounts.find((a) => norm(a.nome) === key)?.id || "" });
    }
    const voce = conti.get(key);
    voce.n++;
    return voce;
  };
  for (const r of righe) {
    const from = account(r.conto);
    if (r.tipo === "trasferimento") { account(r.contoDest); continue; }
    if (!r.metodo) from[r.tipo] = true;
    const key = categoryKey(r);
    if (!categorie.has(key)) {
      const { match, gruppo, nomeNuovo } = leggiCategoria(r, data.categories);
      categorie.set(key, { key, nome: r.categoria, nomeNuovo, tipo: r.tipo, n: 0, proposta: gruppo ? `${match.id}::${gruppo}` : "" });
    }
    categorie.get(key).n++;
  }
  return { categorie: [...categorie.values()], conti: [...conti.values()] };
}

/**
 * Trasforma le righe in movimenti secondo le scelte:
 * `categorie[chiave]` = "id::Gruppo" | "nuova::Gruppo" | "skip", `conti[chiave]` = id | "skip",
 * `metodi[chiave]` = { spesa, entrata }.
 */
export function preparaImport(righe, scelte, data) {
  const movimenti = [], esclusi = [], nuove = new Map();
  const nomeConto = (id) => data.accounts.find((a) => a.id === id)?.nome || "";
  const conto = (nome) => {
    const id = scelte.conti[norm(nome)];
    return id && id !== "skip" ? id : "";
  };
  let ordine = Math.max(-1, ...data.categories.map((c) => c.ordine ?? -1));

  for (const r of righe) {
    const transfer = r.tipo === "trasferimento";
    const from = conto(r.conto);
    const to = transfer ? conto(r.contoDest) : "";
    const scelta = transfer ? "" : scelte.categorie[categoryKey(r)] || "skip";
    const motivo = !from || (transfer && !to) ? "conto da non importare"
      : transfer && from === to ? "trasferimento sullo stesso conto"
      : scelta === "skip" ? "categoria da non importare"
      : "";
    if (motivo) { esclusi.push({ riga: r.riga, motivo }); continue; }

    const base = { riga: r.riga, tipo: r.tipo, importo: r.importo, data: r.data, conto: from };
    if (transfer) {
      movimenti.push({ ...base, contoDest: to, categoria: null, sottocategoria: "", metodo: "Trasferimento", note: r.note || `Trasferimento: ${nomeConto(from)} ➔ ${nomeConto(to)}`, tags: [] });
      continue;
    }
    let [categoria, gruppo] = scelta.split("::");
    if (categoria === "nuova") {
      // "X Needs" e "X Wants" creati insieme sono una categoria sola in due gruppi
      const { nomeNuovo } = leggiCategoria(r, data.categories);
      const key = `${r.tipo}:${norm(nomeNuovo)}`;
      if (!nuove.has(key)) {
        ordine++;
        nuove.set(key, { id: uid(), nome: nomeNuovo, gruppo, icona: "✨", colore: PALETTE[ordine % PALETTE.length], sottocategorie: [], ordine });
      }
      const nuova = nuove.get(key);
      if (!getCategoryGroups(nuova).includes(gruppo)) nuova.gruppo += `|${gruppo}`;
      categoria = nuova.id;
    }
    const predefinito = (r.tipo === "entrata" ? metodiEntrata : metodiSpesa)[0];
    movimenti.push({ ...base, categoria, gruppo, sottocategoria: "", metodo: r.metodo || scelte.metodi[norm(r.conto)]?.[r.tipo] || predefinito, note: r.note, tags: r.tags });
  }

  return { movimenti, esclusi, categorie: [...nuove.values()], doppioni: findDuplicates(movimenti, data.transactions) };
}

/**
 * Stessa data e stesso importo di un movimento già presente: la descrizione non conta, può essere scritta diversa.
 * `certo` se coincidono anche tipo e conti. Ogni movimento presente vale per un solo doppione.
 */
function findDuplicates(movimenti, transactions) {
  const present = new Map();
  for (const t of transactions) {
    if (t.deletedAt) continue;
    const key = `${t.data}|${cents(t.importo)}`;
    if (!present.has(key)) present.set(key, []);
    present.get(key).push(t);
  }
  const found = new Map();
  for (const certo of [true, false]) {
    for (const m of movimenti) {
      if (found.has(m.riga)) continue;
      const list = present.get(`${m.data}|${m.importo}`) || [];
      const i = list.findIndex((t) => !certo || (t.tipo === m.tipo && t.conto === m.conto && (t.contoDest || "") === (m.contoDest || "")));
      if (i >= 0) found.set(m.riga, { riga: m.riga, movimento: m, esistente: list.splice(i, 1)[0], certo });
    }
  }
  return [...found.values()].sort((a, b) => a.riga - b.riga);
}

/**
 * Aggiunge ai dati i movimenti scelti e le categorie nuove che usano.
 * Con `mantieniSaldi` il saldo iniziale dei conti assorbe la differenza, così il saldo di `oggi` non cambia.
 */
export function applicaImport(d, { movimenti, categorie }, mantieniSaldi, oggi) {
  const balances = () => balancesAt(d.accounts, d.transactions.filter((t) => !t.deletedAt), oggi);
  const before = balances();
  const used = new Set(movimenti.map((m) => m.categoria));
  d.categories.push(...categorie.filter((c) => used.has(c.id)));
  for (const movimento of movimenti) {
    const tx = { ...movimento, id: uid() };
    delete tx.riga;
    d.transactions.push(tx);
  }
  d.transactions.sort((a, b) => b.data.localeCompare(a.data));
  if (mantieniSaldi) {
    const after = balances();
    for (const account of d.accounts) {
      if (before[account.id] !== after[account.id]) {
        account.saldoIniziale = cents(account.saldoIniziale + before[account.id] - after[account.id]);
      }
    }
  }
  return d;
}
