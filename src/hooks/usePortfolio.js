import { PALETTE } from '../config/constants'; 
import { useMemo, useState } from 'react';
import { monthKey } from '../utils/helpers';
import { portfolioTimeline, positionOf } from '../utils/finance';

export function usePortfolio(assets, trades, quotes, snapshots) {
  const [now] = useState(() => Date.now());
  return useMemo(() => {
    const posizioni = (assets || []).map((a) => {
      const { ops, qta, costo, medio, realizzato, dividendi, commissioni } = positionOf((trades || []).filter((t) => t.assetId === a.id));
      const q = (quotes || {})[a.id];
      const prezzo = q?.prezzo || 0;
      const valore = qta * prezzo;
      const pl = prezzo ? valore - costo : 0;
      return { ...a, ops, qta, costo, medio, prezzo, valore, pl, plPct: costo ? (pl / costo) * 100 : 0, realizzato, dividendi, commissioni, varGiorno: q?.varGiorno ?? null, aggiornato: q?.ts, senzaPrezzo: !prezzo && qta > 0 };
    });
    const aperte = posizioni.filter((p) => p.qta > 0.0000001);
    const investito = aperte.reduce((s, p) => s + p.costo, 0);
    const valore = aperte.reduce((s, p) => s + p.valore, 0);
    const pl = aperte.reduce((s, p) => s + p.pl, 0);
    const dividendi = posizioni.reduce((s, p) => s + p.dividendi, 0);
    const realizzato = posizioni.reduce((s, p) => s + p.realizzato, 0);
    const varGiorno = aperte.reduce((s, p) => s + (p.varGiorno != null ? (p.valore * p.varGiorno) / 100 : 0), 0);

    const raggruppa = (campo) => {
      const m = {};
      aperte.forEach((p) => { const k = p[campo] || "Altro"; m[k] = (m[k] || 0) + p.valore; });
      return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([name, value], i) => ({ name, value: Math.round(value), fill: PALETTE[i % PALETTE.length] }));
    };

    const priceHistoryByAsset = {};
    (assets || []).forEach((a) => {
      const storico = (quotes || {})[a.id]?.storico || [];
      priceHistoryByAsset[a.id] = storico.slice().sort((x, y) => x.data.localeCompare(y.data)).reduce((map, entry) => {
        const mk = monthKey(entry.data);
        map[mk] = entry.prezzo;
        return map;
      }, {});
    });
    const snapshotByMonth = (snapshots || []).reduce((map, s) => { if (s?.mese) map[s.mese] = s; return map; }, {});

    // il mese in corso usa la quotazione di oggi, anche se inserita a mano
    const meseOggi = monthKey(new Date());
    posizioni.forEach((p) => { if (p.prezzo) priceHistoryByAsset[p.id][meseOggi] = p.prezzo; });
    const timeline = portfolioTimeline(trades || [], priceHistoryByAsset, snapshotByMonth, meseOggi);
    const primo = (trades || []).filter((t) => t.tipo === "acquisto").sort((a, b) => a.data.localeCompare(b.data))[0];
    const anni = primo ? Math.max(0.08, (now - Date.parse(primo.data + "T12:00")) / 31557600000) : 0;
    const twr = investito ? (pl / investito) * 100 : 0;
    const annuo = anni > 0.25 && investito ? (Math.pow(1 + pl / investito, 1 / anni) - 1) * 100 : null;

    return { posizioni, aperte, investito, valore, pl, plPct: investito ? (pl / investito) * 100 : 0, dividendi, realizzato, varGiorno,
      perArea: raggruppa("area"), perSettore: raggruppa("settore"), perValuta: raggruppa("valuta"),
      perAsset: aperte.map((p, i) => ({ name: p.nome, value: Math.round(p.valore), fill: PALETTE[i % PALETTE.length], peso: valore ? (p.valore / valore) * 100 : 0 })).sort((a, b) => b.value - a.value),
      timeline, twr, annuo, senzaPrezzi: aperte.some((p) => p.senzaPrezzo), portfolioSnapshots: snapshots || [] };
  }, [assets, trades, quotes, snapshots, now]);
}