/** Ultima chiusura con data precedente al giorno di borsa (date AAAA-MM-GG, in ordine). */
export function previousClose(history, tradingDay) {
  return history.findLast((point) => point.data < tradingDay)?.prezzo ?? null;
}
