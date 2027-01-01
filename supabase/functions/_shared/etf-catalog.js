// Catalogo condiviso: lo usano l'app e la chiusura mensile del portafoglio sul server.
export const ETF_CATALOG = [
  { t: "VWCE", isin: "IE00BK5BQT80", nome: "Vanguard FTSE All-World UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VWCE.MI" },
  { t: "VFEA", isin: "IE00BK5BR733", nome: "Vanguard FTSE Emerging Markets UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario emergenti", area: "Globale", settore: "Diversificato", y: "VFEA.MI" },
  { t: "VHVE", isin: "IE00BK5BQV03", nome: "Vanguard FTSE Developed World UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario paesi sviluppati", area: "Globale", settore: "Diversificato", y: "VHVE.MI" },
  { t: "VWRL", isin: "IE00B3RBWM25", nome: "Vanguard FTSE All-World UCITS ETF Dist", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VWRL.MI" },
  { t: "SWDA", isin: "IE00B4L5Y983", nome: "iShares Core MSCI World UCITS ETF USD (Acc)", borsa: "Borsa Italiana", val: "EUR", em: "iShares", cat: "Azionario paesi sviluppati", area: "Globale", settore: "Diversificato", y: "SWDA.MI" },
  { t: "VUSA", isin: "IE00B3XXRP09", nome: "Vanguard S&P 500 UCITS ETF Dist", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario USA", area: "USA", settore: "Diversificato", y: "VUSA.MI" },
  { t: "EIMI", isin: "IE00BKM4GZ66", nome: "iShares Core MSCI EM IMI UCITS ETF Acc", borsa: "Borsa Italiana", val: "EUR", em: "iShares", cat: "Azionario emergenti", area: "Emergenti", settore: "Diversificato", y: "EIMI.MI" },
  { t: "VALL", isin: "IE000VAHT5T0", nome: "Vanguard FTSE Global All-Cap UCITS ETF (USD) Acc", borsa: "Borsa italiana", val: "EUR", em: "Vanguard", cat: "Azionario globale", area: "Globale", settore: "Diversificato", y: "VALL-ETFP.MI" },
  { t: "XEON", isin: "LU0290358497", nome: "Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C", borsa: "Borsa Italiana", val: "EUR", em: "Xtrackers", cat: "Monetario euro", area: "Europa", settore: "Monetario", y: "XEON.MI" },
  { t: "VHYL", isin: "IE00B8GKDB10", nome: "Vanguard FTSE All-World High Dividend Yield UCITS ETF", borsa: "Borsa Italiana", val: "EUR", em: "Vanguard", cat: "Azionario dividendi", area: "Globale", settore: "Diversificato", y: "VHYL.MI" },
  { t: "BTC", isin: "", nome: "Bitcoin", borsa: "Crypto", val: "EUR", em: "—", cat: "Criptovaluta", area: "Globale", settore: "Crypto", cg: "bitcoin", tipo: "Crypto" },
  { t: "ETH", isin: "", nome: "Ethereum", borsa: "Crypto", val: "EUR", em: "—", cat: "Criptovaluta", area: "Globale", settore: "Crypto", cg: "ethereum", tipo: "Crypto" },
];

export const catalogoDi = (a) => ETF_CATALOG.find((e) => e.isin && a.isin && e.isin === a.isin && (!a.mercato || e.borsa === a.mercato)) || ETF_CATALOG.find((e) => e.t === (a.ticker || "").toUpperCase());
export const simboloYahoo = (a) => catalogoDi(a)?.y || a.ticker;
