// Quale logo dare a un movimento, ricavandolo dalla sua descrizione.

// Catalogo di marchi e compagnie popolari (Italia e internazionale)
export const POPULAR_COMPANIES = [
  // Streaming, Tech & Gaming
  "Amazon", "Apple", "Netflix", "Spotify", "Google", "YouTube", 
  "Disney+", "Microsoft", "PlayStation", "Nintendo", "Steam", "Adobe", "OpenAI", 
  "ChatGPT", "GitHub", "Notion", "Dropbox", "Twitch", "DAZN", "Audible", "Canva",
  
  // Supermercati & Spesa
  "Esselunga", "Conad", "Coop", "Carrefour", "Lidl", "Eurospin", "Pam", "Aldi", 
  "Tigros", "Bennet", "Crai", "MD", "Despar", "Penny Market", "Iper", "NaturaSì",
  
  // Ristoranti & Delivery
  "Deliveroo", "Just Eat", "Glovo", "Uber Eats", "McDonald's", "Burger King", 
  "Starbucks", "KFC", "Poke House", "Autogrill", "Domino's", "Too Good To Go",
  
  // Viaggi, Trasporti & Carburante
  "Trenitalia", "Italo", "Frecciarossa", "Ryanair", "EasyJet", "Wizz Air", 
  "Lufthansa", "Vueling", "ITA Airways", "Air France", "Uber", "Bolt", "FreeNow", 
  "Telepass", "Eni", "IP", "Q8", "Tamoil", "Esso", "Shell", "Booking.com", 
  "Airbnb", "Expedia", "TripAdvisor", "Lime", "Dott",
  
  // Shopping, Abbigliamento & Casa
  "Zara", "H&M", "Decathlon", "Nike", "Adidas", "Zalando", "ASOS", "Shein", 
  "Uniqlo", "IKEA", "Leroy Merlin", "MediaWorld", "Unieuro", "Euronics", 
  "Sephora", "Douglas", "ManoMano", "eBay", "Vinted", "AliExpress", "Temu", 
  "OVS", "Pull&Bear", "Bershka", "Stradivarius", "Mango",
  
  // Utenze & Telecomunicazioni
  "Enel", "Enel Energia", "Eni Plenitude", "A2A", "Edison", "Acea", "Hera", 
  "Iren", "Sorgenia", "NeN", "Iliad", "Vodafone", "TIM", "WindTre", "Fastweb", 
  "Very Mobile", "Ho Mobile", "PosteMobile", "Sky", "Eolo",
  
  // Finanza, Banche & Pagamenti
  "PayPal", "Satispay", "Revolut", "BBVA", "Intesa Sanpaolo", "UniCredit", 
  "Poste Italiane", "Fineco", "Hype", "N26", "Isybank", "Webank", "ING", 
  "Banca Mediolanum", "Banco BPM", "BNL", "American Express", "Nexi", "Klarna", 
  "Scalapay", "Trade Republic", "Degiro", "Directa", "Allianz", "Generali", 
  "UnipolSai", "Prima Assicurazioni",
  
  // Salute & Fitness
  "McFIT", "Virgin Active", "FitActive", "Anytime Fitness", "Synlab"
];

/** Accenti, maiuscole e punteggiatura non contano; l'apostrofo di "all'Esselunga" separa, quello di "McDonald's" no. */
const nameKey = (text) => String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/['’]s\b/g, "s").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// anche parole o nomi comuni: valgono solo se sono tutta la descrizione
const AMBIGUI = new Set(["dott", "douglas", "domino", "dominos", "esso", "generali", "hera", "ing", "ip", "iper", "iren", "italo", "lime", "mango", "md", "pam", "sky", "tim"]);

const usabile = (t) => !t.deletedAt && t.tipo !== "trasferimento";

/** Le compagnie dell'utente, nell'ordine in cui compaiono (i movimenti sono già dal più recente). */
export const knownCompanies = (history) => [...new Set(history.filter(usabile).map((t) => t.compagnia?.trim()).filter(Boolean))];

/** Chiave di confronto → nome da usare; la grafia dell'utente ha la precedenza sul catalogo. */
function companyNames(history) {
  const all = [...knownCompanies(history), ...POPULAR_COMPANIES];
  const names = new Map();
  for (const name of all) {
    const key = nameKey(name);
    if (key && !names.has(key)) names.set(key, name);
  }
  // "McDonald's" si scrive anche "McDonald"
  for (const name of all) {
    const short = nameKey(name.replace(/['’]s\b/gi, ""));
    if (short && !names.has(short)) names.set(short, names.get(nameKey(name)));
  }
  return names;
}

/** Il nome più lungo scritto a parole intere dentro il testo. */
function matchName(text, names) {
  const testo = nameKey(text);
  if (!testo) return "";
  if (names.has(testo)) return names.get(testo);
  const parole = ` ${testo} `;
  let best = "", found = "";
  for (const [key, name] of names) {
    if (key.length > best.length && key.length >= 3 && !AMBIGUI.has(key) && parole.includes(` ${key} `)) {
      best = key;
      found = name;
    }
  }
  return found;
}

/** La compagnia per una descrizione: quella usata l'ultima volta con lo stesso testo, o il nome che contiene. */
export function recognizeCompany(text, history) {
  const testo = nameKey(text);
  if (!testo) return "";
  const uguale = history.find((t) => usabile(t) && nameKey(t.note) === testo);
  return uguale?.compagnia?.trim() || matchName(text, companyNames(history));
}

/**
 * Loghi proponibili ai movimenti che non ne hanno, raggruppati per compagnia.
 * Conta solo il nome scritto nella descrizione: in blocco, un "Pranzo" segnato una volta lo darebbe a tutti.
 */
export function logoProposals(txs) {
  const names = companyNames(txs);
  const gruppi = new Map();
  for (const t of txs) {
    if (!usabile(t) || t.compagnia) continue;
    const compagnia = matchName(t.note, names);
    if (!compagnia) continue;
    if (!gruppi.has(compagnia)) gruppi.set(compagnia, { compagnia, ids: [], descrizioni: new Set() });
    const gruppo = gruppi.get(compagnia);
    gruppo.ids.push(t.id);
    gruppo.descrizioni.add(t.note);
  }
  return [...gruppi.values()]
    .map((g) => ({ ...g, descrizioni: [...g.descrizioni] }))
    .sort((a, b) => b.ids.length - a.ids.length || a.compagnia.localeCompare(b.compagnia));
}

/** Scrive le compagnie scelte, senza toccare i movimenti che ne hanno già una. */
export function applyLogos(data, proposals) {
  const scelta = new Map(proposals.flatMap((p) => p.ids.map((id) => [id, p.compagnia])));
  for (const t of data.transactions) if (!t.compagnia && scelta.has(t.id)) t.compagnia = scelta.get(t.id);
  return data;
}
