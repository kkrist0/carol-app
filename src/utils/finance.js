/** Arrotonda al centesimo: 0,8 - (0,7 + 0,1) non deve lasciare un residuo. */
export const cents = (value) => Math.round(value * 100) / 100;

/** Quantità, costo medio e risultato di un titolo a partire dalle sue operazioni. */
export function positionOf(trades) {
  const ops = [...trades].sort((x, y) => x.data.localeCompare(y.data));
  let qta = 0, costo = 0, realizzato = 0, dividendi = 0, commissioni = 0;
  for (const t of ops) {
    commissioni += t.commissioni || 0;
    if (t.tipo === "acquisto") {
      costo += t.quantita * t.prezzo + (t.commissioni || 0);
      qta += t.quantita;
    } else if (t.tipo === "vendita") {
      const medio = qta ? costo / qta : 0;
      realizzato += t.quantita * (t.prezzo - medio) - (t.commissioni || 0);
      costo -= medio * t.quantita;
      qta -= t.quantita;
    } else if (t.tipo === "dividendo") {
      dividendi += t.quantita * t.prezzo;
    }
  }
  return { ops, qta, costo, medio: qta ? costo / qta : 0, realizzato, dividendi, commissioni };
}

/** Scadenza successiva. `day` è il giorno scelto in origine: dopo un mese corto si torna lì. */
export function nextOccurrence(date, frequency, day) {
  const next = new Date(`${date}T12:00:00`);
  if (frequency === "weekly" || frequency === "every28Days") {
    next.setDate(next.getDate() + (frequency === "weekly" ? 7 : 28));
  } else {
    const months = frequency === "quarterly" ? 3 : frequency === "yearly" ? 12 : 1;
    const wanted = day || next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + months);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(wanted, lastDay));
  }
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

/** Movimenti del cestino che si possono eliminare: senza quello collegato un credito aperto non si rimborsa più. */
export function purgeableIds(transactions, credits = []) {
  const held = new Set(credits.filter((c) => c.riscosso < c.importo).map((c) => c.movimentoId));
  return new Set(transactions.filter((t) => t.deletedAt && !held.has(t.id)).map((t) => t.id));
}

/** Elimina solo ciò che è ancora nel cestino: un movimento ripristinato nel frattempo resta. */
export const withoutPurged = (transactions, ids) => transactions.filter((t) => !(t.deletedAt && ids.has(t.id)));
