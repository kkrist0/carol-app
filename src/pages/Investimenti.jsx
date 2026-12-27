import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { eur, monthKey, labelMk, labelMkShort, todayISO, uid, getCategoryGroups, fmtDate } from "../utils/helpers";
import { PALETTE } from "../config/constants";
import { ArrowDownLeft, ArrowUpRight, Coins, Info, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, GRID } from "../components/charts/chartTheme";
import { BtnPrimary, BtnGhost } from "../components/ui/Buttons";
import { Input, Select, Label } from "../components/ui/Forms";
import { Chip, CountEur, EmptyState } from "../components/ui/Typography";
import Modal from "../components/ui/Modal";
import { ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, Area, Line, PieChart, Pie, Cell, AreaChart } from "recharts";
import { usePortfolio } from "../hooks/usePortfolio"; 
import { ASSET_TYPES, AREE, ETF_CATALOG, marketData, SETTORI, pct } from "../services/markets";
import { createPortal } from "react-dom";
import { Spinner } from "../components/ui/Spinner";
import { ChartTip } from "../components/charts/ChartTip";
import Sparkline from "../components/charts/Sparkline";

export function InvestimentiPage({ data, update, notify, setConfirmDlg }) {
  const [assetModal, setAssetModal] = useState(null);
  const [tradeModal, setTradeModal] = useState(null);
  const [dettaglio, setDettaglio] = useState(null);
  const [aggiornando, setAggiornando] = useState(false);
  const assets = data.assets || [];
  const trades = data.trades || [];
  const pf = usePortfolio(assets, trades, data.quotes, data.portfolioSnapshots);
  const [chartRange, setChartRange] = useState(12);
  const filteredTimeline = chartRange === "all" 
    ? pf.timeline
    : pf.timeline.slice(-chartRange);

  const [esitoAgg, setEsitoAgg] = useState(null);
  const [vista, setVista] = useState("portafoglio");
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [snapshotMonth, setSnapshotMonth] = useState(monthKey(new Date()));
  const [snapshotValue, setSnapshotValue] = useState("");
  const [snapshotNote, setSnapshotNote] = useState("");
  const mercatoCaricaRef = useRef(null);
  const needAutoCarica = useRef(true);

  useEffect(() => {
    aggiornaTutti();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (aggiornando || !pf || pf.valore <= 0) return;

    // solo a chiusura del mese: in un altro giorno il portafoglio di oggi non è quello di allora
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    if (now.getDate() !== lastDay || now.getHours() < 18) return;
    const mk = monthKey(now);
    const hasSnapshot = (data.portfolioSnapshots || []).some((s) => s.mese === mk);
    
    if (!hasSnapshot) {
      const timer = setTimeout(() => {
        update((d) => {
          if (!d.portfolioSnapshots) d.portfolioSnapshots = [];
          if (!d.portfolioSnapshots.some((s) => s.mese === mk)) {
            d.portfolioSnapshots.push({
              mese: mk,
              valore: pf.valore,
              note: "Autosalvataggio chiusura mercati"
            });
            d.portfolioSnapshots.sort((a, b) => a.mese.localeCompare(b.mese));
          }
          return d;
        });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [pf, aggiornando, data.portfolioSnapshots, update]);

  const saveAsset = (a) => {
    update((d) => { 
      if (!d.assets) d.assets = []; 
      const i = d.assets.findIndex((x) => x.id === a.id); 
      if (i >= 0) d.assets[i] = a; 
      else d.assets.push(a); 
      return d; 
    });
    setAssetModal(null); 
    notify(assets.some((x) => x.id === a.id) ? "Strumento aggiornato" : `${a.nome} aggiunto`);
  };

  const ensureInvestmentCategoryId = (d) => {
    if (!d.categories) d.categories = [];
    let cat = d.categories.find((c) => c.id === "etf" || (c.nome || "").toLowerCase() === "etf" || getCategoryGroups(c).includes("Investimenti"));
    if (!cat) {
      cat = { id: "etf", nome: "ETF", gruppo: "Investimenti", icona: "📈", colore: "#A78BFA", sottocategorie: [], ordine: d.categories.length };
      d.categories.push(cat);
    } else if (!getCategoryGroups(cat).includes("Investimenti")) {
      cat.gruppo = [cat.gruppo, "Investimenti"].filter(Boolean).join("|");
    }
    return cat.id;
  };

  const handleTimelineClick = (state) => {
  if (!state) return;

  let itemData = state.activePayload?.[0]?.payload;
  const index = state.activeTooltipIndex ?? state.activeIndex;
  if (!itemData && index != null && filteredTimeline?.[index]) {
    itemData = filteredTimeline[index];
  }

  const mk = itemData?.mese;
  const valore = itemData?.Valore;

  if (!mk) return;

  const snapshot = (data.portfolioSnapshots || []).find((s) => s.mese === mk);
  const currentMk = monthKey(new Date().toISOString());
  
  if (mk === currentMk && !snapshot) {
    notify("Lo snapshot per questo mese verrà creato in automatico l'ultimo giorno dopo le 18:00.");
    return; 
  }

  setSnapshotMonth(mk);
  
  if (snapshot) {
    setSnapshotValue(String(snapshot.valore).replace(".", ","));
    setSnapshotNote(snapshot.note || "");
  } else if (valore != null) {
    setSnapshotValue(String(valore).replace(".", ","));
    setSnapshotNote("");
  } else {
    setSnapshotValue("");
    setSnapshotNote("");
  }
  setSnapshotModalOpen(true);
  };

  const saveManualSnapshot = () => {
    const valore = Number(String(snapshotValue || "").replace(/,/g, "."));
    if (!snapshotMonth || !Number.isFinite(valore) || valore <= 0) {
      notify("Inserisci un valore valido prima di salvare.");
      return;
    }
    update((d) => {
      if (!d.portfolioSnapshots) d.portfolioSnapshots = [];
      const existing = d.portfolioSnapshots.find((s) => s.mese === snapshotMonth);
      if (existing) {
        existing.valore = valore;
        existing.note = snapshotNote || `Valutazione manuale ${labelMk(snapshotMonth)}`;
      } else {
        d.portfolioSnapshots.push({ mese: snapshotMonth, valore, note: snapshotNote || `Valutazione manuale ${labelMk(snapshotMonth)}` });
      }
      d.portfolioSnapshots.sort((a, b) => a.mese.localeCompare(b.mese));
      return d;
    });
    notify(`Valutazione fine mese salvata per ${labelMk(snapshotMonth)}: ${eur(valore)}`);
    setSnapshotValue("");
    setSnapshotNote("");
    setSnapshotModalOpen(false);
  };

  // eliminata l'operazione, il suo movimento va nel cestino (recuperabile)
  const trashLinkedTx = (d, trades) => {
    const ids = new Set(trades.map((t) => t.linkedTxId).filter(Boolean));
    for (const tx of d.transactions || []) {
      if (ids.has(tx.id) && !tx.deletedAt) tx.deletedAt = new Date().toISOString();
    }
  };

  const saveTrade = ({ conto, ...input }) => {
    update((d) => {
      // copia: React può rieseguire la funzione, che non deve modificare l'oggetto esterno
      const t = { ...input };
      if (!d.trades) d.trades = [];
      const i = d.trades.findIndex((x) => x.id === t.id);
      const prev = i >= 0 ? d.trades[i] : null;
      if (i >= 0) d.trades[i] = t; else d.trades.push(t);

      const linked = (d.transactions || []).find((x) => x.id === prev?.linkedTxId);
      if (linked) t.linkedTxId = linked.id;
      if (t.tipo === "acquisto" || t.tipo === "vendita") {
        const asset = assets.find((a) => a.id === t.assetId);
        const isBuy = t.tipo === "acquisto";
        const note = `${isBuy ? "Acquisto" : "Vendita"} ${asset?.nome || "strumento"}`;
        const txAmount = isBuy
          ? (t.quantita * t.prezzo) + (t.commissioni || 0)
          : (t.quantita * t.prezzo) - (t.commissioni || 0);
        if (linked) {
          // categoria, tag e note scritte a mano restano come sono
          Object.assign(linked, { tipo: isBuy ? "spesa" : "entrata", importo: txAmount, data: t.data, conto });
          if (/^(Acquisto|Vendita) /.test(linked.note || "")) linked.note = note;
        } else if (conto) {
          const tx = { id: uid(), tipo: isBuy ? "spesa" : "entrata", importo: txAmount, data: t.data, categoria: ensureInvestmentCategoryId(d), conto, metodo: "Investimento", note, tags: ["investimento"] };
          if (!d.transactions) d.transactions = [];
          d.transactions.unshift(tx);
          t.linkedTxId = tx.id;
        }
      } else if (linked) {
        trashLinkedTx(d, [prev]);
        delete t.linkedTxId;
      }
      if (d.transactions) d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      return d;
    });
    setTradeModal(null); 
    notify("Operazione registrata");
  };

  const setPrezzo = (assetId, q) => update((d) => { 
    if (!d.quotes) d.quotes = {}; 
    d.quotes[assetId] = { ...(d.quotes[assetId] || {}), ...q }; 
    return d; 
  });

  async function aggiornaTutti() {
    if (!pf?.aperte?.length || !marketData?.quote) return;
    setAggiornando(true);
    let ok = 0; 
    const falliti = [];
    for (const a of pf.aperte) {
      try {
        const q = await marketData.quote(a, { forza: true });
        setPrezzo(a.id, { prezzo: q.prezzo, varGiorno: q.variazione, valuta: q.valuta || a.valuta, fonte: q.fonte, ts: new Date().toISOString() });
        update((d) => {
          if (!d.quotes) d.quotes = {};
          const st = d.quotes[a.id]?.storico || [];
          const oggi = todayISO();
          const senzaOggi = st.filter((p) => p.data !== oggi);
          d.quotes[a.id] = { ...(d.quotes[a.id] || {}), storico: [...senzaOggi, { data: oggi, prezzo: q.prezzo }].slice(-400) };
          return d;
        });
        ok++;
      } catch (e) { 
        falliti.push({ nome: a.nome, motivo: e.message, suggerimento: e.suggerimento }); 
      }
    }
    setAggiornando(false);
    setEsitoAgg(falliti.length ? { ok, falliti } : null);
    notify(falliti.length ? `Quotazioni aggiornate: ${ok}, non riuscite: ${falliti.length}` : `${ok} quotazioni aggiornate`);
  };

  const plTone = (pf?.pl || 0) >= 0 ? "text-up" : "text-down";

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Investimenti" wide>
        <Segmented label="Vista" value={vista} onChange={setVista} options={[{ value: "portafoglio", label: "Portafoglio" }, { value: "mercato", label: "Mercato" }]} />
        {vista === "portafoglio" && (
          <BtnGhost onClick={aggiornaTutti} disabled={aggiornando || !pf?.aperte?.length}>
            {aggiornando ? <><Spinner />Aggiorno…</> : <><RefreshCw className="h-4 w-4" aria-hidden="true" />Quotazioni</>}
          </BtnGhost>
        )}
        <BtnPrimary onClick={() => setAssetModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Strumento</BtnPrimary>
      </PageHeader>

      {vista === "mercato" ? (
        <MercatoPanel 
          assets={assets} 
          notify={notify} 
          onCaricaReady={(fn) => { 
            mercatoCaricaRef.current = fn; 
            if (needAutoCarica.current && fn) { 
              try { fn(); } catch {
                //ignoriamo le exception
              } 
              needAutoCarica.current = false; 
            } 
          }} 
          onAggiungi={(e, q) => {
            const esistente = assets.find((a) => (a.isin && a.isin === e.isin) || a.ticker === e.t);
            if (esistente) { setTradeModal({ assetId: esistente.id, prezzo: q?.prezzo || "" }); return; }
            setAssetModal({ 
              nome: e.nome, ticker: e.t, isin: e.isin, tipo: e.tipo || "ETF", mercato: e.borsa, valuta: e.val,
              area: AREE?.includes(e.area) ? e.area : "Globale", settore: SETTORI?.includes(e.settore) ? e.settore : "Diversificato",
              emittente: e.em, categoria: e.cat, sym_y: e.y || "", sym_s: e.s || "" 
            });
          }} 
        />
      ) : (
        <>
          {esitoAgg && (
            <Card className="p-4 mb-4 border-warn/40">
              <div className="flex items-start gap-3">
                <Info className="h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-warn">{esitoAgg.ok > 0 ? `${esitoAgg.ok} quotazioni aggiornate, ` : ""}{esitoAgg.falliti.length === 1 ? "1 quotazione non recuperata" : `${esitoAgg.falliti.length} quotazioni non recuperate`}</p>
                  <p className="text-xs text-muted mt-0.5">{esitoAgg.falliti[0]?.nome}: {esitoAgg.falliti[0]?.suggerimento || esitoAgg.falliti[0]?.motivo}</p>
                  <p className="text-xs text-muted mt-1">Puoi sempre inserire il prezzo a mano dal dettaglio dello strumento.</p>
                </div>
                <button onClick={() => setEsitoAgg(null)} className="-my-3 -mr-2 min-h-11 min-w-11 px-2 text-xs text-muted hover:text-ink transition-colors">Chiudi</button>
              </div>
            </Card>
          )}

          {assets.length === 0 ? (
            <Card className="p-8 text-center">
              <h2 className="font-display text-lg text-ink">Portafoglio vuoto</h2>
              <p className="text-xs text-muted mt-1 mb-4">Qui compaiono gli strumenti che possiedi. Aggiungine uno e registra i tuoi acquisti, oppure guarda i prezzi nella scheda Mercato.</p>
              <div className="flex flex-wrap justify-center gap-2 mb-4">
                {(ETF_CATALOG || []).slice(0, 6).map((e) => (
                  <button 
                    key={e.t} 
                    onClick={() => setAssetModal({ nome: e.nome, ticker: e.t, isin: e.isin, tipo: "ETF", mercato: e.borsa, valuta: e.val, area: AREE?.includes(e.area) ? e.area : "Globale", settore: SETTORI?.includes(e.settore) ? e.settore : "Diversificato", emittente: e.em, categoria: e.cat, sym_y: e.y || "", sym_s: e.s || "" })}
                    className="px-2.5 py-1.5 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted hover:text-ink transition-all"
                  >
                    + {e.t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <BtnPrimary onClick={() => setAssetModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Aggiungi strumento</BtnPrimary>
                <BtnGhost onClick={() => setVista("mercato")}>Vedi il mercato</BtnGhost>
              </div>
            </Card>
          ) : (
            <>
              {/* Hero Portafoglio */}
              <Card className="mb-5 p-5 sm:p-6">
                <div className="relative flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted mb-1">Valore del portafoglio</p>
                    <CountEur value={pf?.valore || 0} cls="font-display text-4xl sm:text-5xl text-ink tabular-nums" />
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <Chip tone={(pf?.pl || 0) >= 0 ? "up" : "down"}>{(pf?.pl || 0) >= 0 ? "+" : "−"}{eur(Math.abs(pf?.pl || 0))} ({pct(pf?.plPct || 0)})</Chip>
                      {pf?.varGiorno !== 0 && <Chip tone={(pf?.varGiorno || 0) >= 0 ? "up" : "down"}>oggi {(pf?.varGiorno || 0) >= 0 ? "+" : "−"}{eur(Math.abs(pf?.varGiorno || 0))}</Chip>}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted">Capitale investito</p>
                    <p className="font-display text-xl text-ink tabular-nums">{eur(pf?.investito || 0)}</p>
                  </div>
                </div>
                {pf?.senzaPrezzi && (
                  <p className="text-xs text-warn mt-3">Alcuni strumenti non hanno un prezzo: aggiorna le quotazioni o inseriscilo a mano dal dettaglio.</p>
                )}
              </Card>

              {/* KPI Cards */}
              <div className="mb-5">
                <StatGroup
                  items={[
                    { label: "Profitto o perdita", value: eur(pf?.pl || 0), hint: pct(pf?.plPct || 0), tone: plTone },
                    { label: "Rendimento annuo", value: pf?.annuo != null ? pct(pf.annuo, 1) : "—", hint: "stima annualizzata", tone: (pf?.annuo ?? 0) >= 0 ? "text-up" : "text-down" },
                    { label: "Dividendi incassati", value: eur(pf?.dividendi || 0), hint: "totale storico" },
                    { label: "Realizzato", value: eur(pf?.realizzato || 0), hint: "da vendite chiuse", tone: (pf?.realizzato || 0) >= 0 ? "text-up" : "text-down" },
                  ]}
                />
              </div>

              {/* Grafici principali */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 mb-5">
                <Card className="lg:col-span-3 p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <h2 className="font-display text-lg text-ink">Capitale investito nel tempo</h2>
                    <Segmented
                      label="Periodo del grafico"
                      className="self-start sm:self-auto"
                      value={chartRange}
                      onChange={setChartRange}
                      options={[{ value: 6, label: "6M" }, { value: 12, label: "1A" }, { value: 36, label: "3A" }, { value: "all", label: "Tutto" }]}
                    />
                  </div>
                  <div className="h-52 sm:h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={filteredTimeline || []} onClick={handleTimelineClick}>
                        <CartesianGrid vertical={false} stroke={GRID} style={{ pointerEvents: "none" }}/>
                        <XAxis dataKey="label" {...AXIS} minTickGap={16}/>
                        <YAxis {...AXIS} width={48}/>
                        <Tooltip content={<ChartTip />}/>
                        <Area type="monotone" dataKey="Investito" stroke="var(--muted)" strokeWidth={2.5} fill="var(--muted)" fillOpacity={0.14} animationDuration={600} style={{ pointerEvents: "none" }}/>
                        <Line type="monotone" dataKey="Valore" stroke="var(--accent)" strokeWidth={2.5} dot={false} animationDuration={600} connectNulls={false} style={{ pointerEvents: "none" }}/>
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs text-muted mt-2">Clicca un punto del grafico per salvare il valore di mercato a fine mese.</p>
                  {(pf?.portfolioSnapshots || []).length > 0 && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-ink">
                      {pf.portfolioSnapshots.slice(-4).reverse().map((s) => (
                        <div key={s.mese} className="rounded-[10px] bg-raised border border-line p-2">
                          <div className="flex items-center justify-between gap-3">
                            <span>{labelMk(s.mese)}</span>
                            <span className="font-semibold tabular-nums">{eur(s.valore)}</span>
                          </div>
                          <p className="text-xs text-muted mt-1 truncate">{s.note || "Salvato dal grafico"}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="lg:col-span-2 p-5">
                  <h2 className="mb-3 font-display text-lg text-ink">Allocazione</h2>
                  <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-stretch gap-3">
                    <div className="h-40 w-full sm:w-1/2 lg:w-full shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={pf?.perAsset || []} dataKey="value" innerRadius="55%" outerRadius="85%" paddingAngle={3} animationDuration={1000}>
                            {(pf?.perAsset || []).map((e, i) => <Cell key={i} fill={e.fill} stroke="transparent" />)}
                          </Pie>
                          <Tooltip content={<ChartTip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid flex-1 grid-cols-1 gap-y-1.5 text-sm">
                      {(pf?.perAsset || []).slice(0, 8).map((d) => (
                        <div key={d.name} className="flex items-center justify-between gap-2 min-w-0">
                          <span className="flex items-center gap-1.5 text-ink truncate"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.fill }} />{d.name}</span>
                          <span className="text-muted tabular-nums shrink-0">{d.peso?.toFixed(0)}%</span>
                        </div>
                      ))}
                      {!pf?.perAsset?.length && <p className="text-muted">Nessuna posizione aperta.</p>}
                    </div>
                  </div>
                </Card>
              </div>

              {/* Posizioni */}
              <Card className="p-4 sm:p-5 mb-5">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <h2 className="font-display text-lg text-ink">Posizioni</h2>
                  <BtnGhost onClick={() => setTradeModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Operazione</BtnGhost>
                </div>
                <div className="space-y-2">
                  {(pf?.posizioni || []).map((p, i) => (
                    <button 
                      key={p.id} 
                      onClick={() => setDettaglio(p.id)}
                      className="flex w-full items-center gap-3 rounded-[10px] border border-line bg-raised p-3 text-left transition-colors hover:border-edge hover:bg-field-muted"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink max-[359px]:hidden" style={{ background: PALETTE[i % PALETTE.length] + "40" }}>
                        {(p.ticker || p.nome).slice(0, 4)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-ink truncate">{p.nome}</p>
                        <p className="text-xs text-muted truncate">
                          {p.qta > 0 ? `${p.qta.toLocaleString("it-IT", { maximumFractionDigits: 4 })} quote, medio ${eur(p.medio)}` : "posizione chiusa"}
                          {p.prezzo ? `, ultimo ${eur(p.prezzo)}` : ", prezzo mancante"}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm text-ink tabular-nums">{eur(p.valore)}</p>
                        {p.qta > 0 && p.prezzo > 0 && (
                          <p className={`text-xs tabular-nums ${p.pl >= 0 ? "text-up" : "text-down"}`}>{p.pl >= 0 ? "+" : ""}{eur(p.pl)} ({pct(p.plPct, 1)})</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </Card>

              {/* Ripartizioni */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[["Area geografica", pf?.perArea || []], ["Settore", pf?.perSettore || []], ["Valuta", pf?.perValuta || []]].map(([titolo, dati]) => {
                  const tot = dati.reduce((s, d) => s + d.value, 0) || 1;
                  return (
                    <Card key={titolo} className="p-4">
                      <h2 className="mb-2.5 text-sm font-semibold text-muted">{titolo}</h2>
                      <div className="space-y-2">
                        {dati.map((d) => (
                          <div key={d.name}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-ink truncate">{d.name}</span>
                              <span className="text-muted tabular-nums">{((d.value / tot) * 100).toFixed(0)}%</span>
                            </div>
                            <Meter className="h-1.5" label={`${d.name}: ${((d.value / tot) * 100).toFixed(0)}%`} max={tot} segments={[{ key: d.name, value: d.value, color: d.fill }]} />
                          </div>
                        ))}
                        {!dati.length && <p className="text-xs text-muted">Nessun dato.</p>}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Modali */}
      {typeof AssetModal !== "undefined" && <AssetModal open={!!assetModal} asset={assetModal} onClose={() => setAssetModal(null)} onSave={saveAsset} />}
      {typeof TradeModal !== "undefined" && <TradeModal open={!!tradeModal} trade={tradeModal} assets={assets} data={data} onClose={() => setTradeModal(null)} onSave={saveTrade} />}
      
      <Modal open={snapshotModalOpen} onClose={() => setSnapshotModalOpen(false)} title={snapshotModalOpen ? `Valutazione di ${labelMk(snapshotMonth).toLowerCase()}` : "Valutazione fine mese"}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Periodo</Label>
              <Select value={snapshotMonth} onChange={(e) => setSnapshotMonth(e.target.value)}>
                {(pf?.timeline?.length ? pf.timeline : [{ mese: monthKey(new Date()), label: labelMkShort(monthKey(new Date())) }]).map((row) => (
                  <option key={row.mese} value={row.mese}>{labelMk(row.mese)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Valore di fine mese</Label>
              <Input
                required
                data-modal-invalid={String(!String(snapshotValue || "").trim() || !Number.isFinite(Number(String(snapshotValue || "").replace(/,/g, "."))) || Number(String(snapshotValue || "").replace(/,/g, ".")) <= 0)}
                data-modal-message="Inserisci un valore maggiore di zero."
                type="text"
                value={snapshotValue}
                onChange={(e) => setSnapshotValue(e.target.value)}
                placeholder="12345,67"
              />
            </div>
          </div>
          <div>
            <Label>Nota</Label>
            <Input value={snapshotNote} onChange={(e) => setSnapshotNote(e.target.value)} placeholder="Es. valore report broker" />
          </div>
          <p className="text-xs text-muted">Inserisci un valore manuale o modifica quello esistente per questo mese. Il grafico usa la valutazione manuale quando presente.</p>
        </div>
        <div className="modal-actions flex justify-end gap-3 mt-5">
          <BtnGhost onClick={() => setSnapshotModalOpen(false)}>Annulla</BtnGhost>
          <BtnPrimary onClick={saveManualSnapshot}>Salva valutazione</BtnPrimary>
        </div>
      </Modal>

      {dettaglio && typeof AssetDetail !== "undefined" && (
        <AssetDetail 
          pos={pf?.posizioni?.find((p) => p.id === dettaglio)} 
          onClose={() => setDettaglio(null)}
          onEdit={(a) => { setAssetModal(a); setDettaglio(null); }}
          onTrade={(assetId) => setTradeModal({ assetId })}
          onPrezzo={(v) => setPrezzo(dettaglio, { prezzo: v, ts: new Date().toISOString(), fonte: "manuale" })}
          onDelete={(a) => setConfirmDlg({ msg: `Eliminare "${a.nome}" e le sue ${a.ops.length} operazioni? I movimenti collegati andranno nel cestino.`, onOk: () => { update((d) => { trashLinkedTx(d, d.trades.filter((t) => t.assetId === a.id)); d.assets = d.assets.filter((x) => x.id !== a.id); d.trades = d.trades.filter((t) => t.assetId !== a.id); delete d.quotes[a.id]; return d; }); setDettaglio(null); notify("Strumento eliminato"); } })}
          onDelTrade={(id) => update((d) => { trashLinkedTx(d, d.trades.filter((t) => t.id === id)); d.trades = d.trades.filter((t) => t.id !== id); return d; })} 
        />
      )}
    </div>
  );
};

function AssetDetail({ pos, onClose, onEdit, onTrade, onPrezzo, onDelete, onDelTrade }) {
  const [prezzoManuale, setPrezzoManuale] = useState("");
  const [serie, setSerie] = useState(null);
  const [caricando, setCaricando] = useState(false);

  useEffect(() => {
    let vivo = true;
    if (!pos) return;

    // Avvolgiamo in setTimeout per evitare il Cascading Render
    const timer = setTimeout(() => {
      const salvato = pos.quote?.storico;
      if (salvato?.length > 1) { 
        setSerie(salvato); 
        return; 
      }

      setCaricando(true);
      if (typeof marketData !== "undefined" && marketData.history) {
        marketData.history(pos, 90)
          .then((s) => { if (vivo && s?.length) setSerie(s); })
          .catch(() => {})
          .finally(() => vivo && setCaricando(false));
      } else {
        setCaricando(false);
      }
    }, 0);

    return () => { 
      vivo = false; 
      clearTimeout(timer);
    };
  }, [pos]);

  if (!pos) return null;

  // Rimossa la variabile inutilizzata 'acquisti'
  const su = pos.pl >= 0;
  const linea = su ? "var(--up)" : "var(--down)";

  return createPortal(
    <div className="fixed inset-0 z-75 overflow-y-auto" style={{ animation: "fadeIn .2s both" }}>
      <div className="fixed inset-0 bg-black/70 " onClick={onClose} />
      <div className="relative mx-auto min-h-full max-w-3xl overflow-hidden rounded-none border-0 border-line bg-card sm:my-8 sm:min-h-0 sm:rounded-3xl sm:border"
        style={{ animation: "popIn .32s cubic-bezier(.22,1,.36,1) both", paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl text-ink truncate">{pos.nome}</h2>
              <p className="text-xs text-muted">{[pos.tipo, pos.mercato || pos.valuta, pos.ticker, pos.isin, pos.broker].filter(Boolean).join(", ")}</p>
            </div>
            <button onClick={onClose} aria-label="Chiudi" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-ink hover:bg-field-muted"><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>

          <div className="flex flex-wrap items-end gap-4 mb-4">
            <div>
              <p className="font-display text-3xl text-ink tabular-nums">{pos.prezzo ? eur(pos.prezzo) : "—"}</p>
              {pos.varGiorno != null && <span className={`text-sm ${pos.varGiorno >= 0 ? "text-up" : "text-down"}`}>{pct(pos.varGiorno)} oggi</span>}
            </div>
            <div className="ml-auto text-right">
              <p className="text-xs text-muted">Valore posizione</p>
              <p className="font-display text-xl text-ink tabular-nums">{eur(pos.valore)}</p>
              {pos.qta > 0 && pos.prezzo > 0 && <span className={`text-xs ${su ? "text-up" : "text-down"}`}>{su ? "+" : ""}{eur(pos.pl)} ({pct(pos.plPct, 1)})</span>}
            </div>
          </div>

          {/* grafico andamento */}
          <div className="h-48 sm:h-56 rounded-2xl border border-line bg-raised mb-4 p-2">
            {caricando ? (
              <div className="h-full grid place-items-center"><Spinner size={18} /></div>
            ) : serie?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={serie}>
                  <XAxis dataKey="data" {...AXIS} minTickGap={40} />
                  <YAxis domain={["dataMin", "dataMax"]} hide />
                  <Tooltip content={<ChartTip />} />
                  <Area type="monotone" dataKey="prezzo" name="Prezzo" stroke={linea} strokeWidth={2} fill={linea} fillOpacity={0.14} animationDuration={900} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full grid place-items-center text-center px-4">
                <div>
                  <p className="text-xs text-muted">Storico non disponibile senza un provider di quotazioni.</p>
                  <div className="flex gap-2 mt-2 justify-center">
                    <Input type="number" step="0.0001" placeholder="prezzo attuale" value={prezzoManuale} onChange={(e) => setPrezzoManuale(e.target.value)} className="w-36!" />
                    <BtnGhost onClick={() => { const v = Number(prezzoManuale); if (v > 0) { onPrezzo(v); setPrezzoManuale(""); } }}>Aggiorna</BtnGhost>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-4">
            {[
              { l: "Quote", v: (pos.qta || 0).toLocaleString("it-IT", { maximumFractionDigits: 4 }) },
              { l: "Prezzo medio", v: eur(pos.medio) },
              { l: "Investito", v: eur(pos.costo) },
              { l: "Commissioni", v: eur(pos.commissioni) },
            ].map((c) => (
              <div key={c.l} className="rounded-[10px] bg-raised border border-line p-3">
                <p className="text-xs text-muted">{c.l}</p>
                <p className="text-sm text-ink tabular-nums mt-0.5">{c.v}</p>
              </div>
            ))}
          </div>

          {(pos.area || pos.settore || pos.note) && (
            <div className="rounded-[10px] bg-raised border border-line p-3 mb-4">
              <div className="flex flex-wrap gap-2 mb-1.5">
                {pos.area && <Chip>{pos.area}</Chip>}
                {pos.settore && <Chip>{pos.settore}</Chip>}
                {pos.valuta && <Chip>{pos.valuta}</Chip>}
              </div>
              {pos.note && <p className="text-xs text-muted leading-relaxed">{pos.note}</p>}
            </div>
          )}

          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted">Storico operazioni</p>
            <BtnGhost onClick={() => onTrade(pos.id)}><Plus className="h-4 w-4" aria-hidden="true" />Operazione</BtnGhost>
          </div>
          <div className="divide-y divide-line mb-4">
            {(pos.ops || []).slice().reverse().map((o) => (
              <div key={o.id} className="group flex items-center gap-3 py-2.5">
                <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${o.tipo === "acquisto" ? "bg-up/10 text-up" : o.tipo === "vendita" ? "bg-down/10 text-down" : "bg-warn/10 text-warn"}`}>
                  {o.tipo === "acquisto" ? <ArrowDownLeft className="h-4 w-4" /> : o.tipo === "vendita" ? <ArrowUpRight className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink capitalize">{o.tipo}</p>
                  <p className="text-xs text-muted">{fmtDate(o.data)}, {(o.quantita || 0).toLocaleString("it-IT", { maximumFractionDigits: 4 })} × {eur(o.prezzo)}{o.commissioni ? `, commissioni ${eur(o.commissioni)}` : ""}</p>
                </div>
                <span className="text-sm text-ink tabular-nums">{eur(o.quantita * o.prezzo)}</span>
                <button onClick={() => onDelTrade(o.id)} aria-label="Elimina operazione" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-down/10 hover:text-down"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            ))}
            {!(pos.ops || []).length && <EmptyState text="Nessuna operazione registrata." />}
          </div>

          <div className="modal-actions flex flex-wrap items-center gap-2 pt-3 border-t border-line">
            <BtnGhost onClick={() => onEdit(pos)}>Modifica</BtnGhost>
            <button onClick={() => onDelete(pos)} className="min-h-11 px-2 text-sm text-down hover:underline">Elimina</button>
            <div className="flex-1" />
            <BtnPrimary onClick={() => onTrade(pos.id)}><Plus className="h-4 w-4" aria-hidden="true" />Operazione</BtnPrimary>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ---- Mercato: prezzi e andamento degli ETF anche senza possederli ---- */


function MercatoPanel({ assets, onAggiungi, notify, onCaricaReady }) {
  const [dati, setDati] = useState({});       // ticker → { prezzo, variazione, fonte, storico }
  const [caricando, setCaricando] = useState(false);
  const [errore, setErrore] = useState(null);
  const [progresso, setProgresso] = useState(null);
  const [filtro, setFiltro] = useState("");
  
  const posseduti = useMemo(
    () => new Set((assets || []).map((a) => (a.isin || a.ticker || "").toUpperCase())),
    [assets]
  );

  const lista = useMemo(() => {
    const catalog = typeof ETF_CATALOG !== "undefined" ? ETF_CATALOG : [];
    const q = filtro.trim().toUpperCase();
    return catalog.filter(
      (e) =>
        !q ||
        e.t.includes(q) ||
        e.nome.toUpperCase().includes(q) ||
        e.em.toUpperCase().includes(q) ||
        e.cat.toUpperCase().includes(q)
    );
  }, [filtro]);

  const stop = useRef(false);

  const carica = useCallback(async () => {
    setCaricando(true); 
    setErrore(null); 
    stop.current = false;
    let ok = 0, falliti = 0; 
    let primoErrore = null;

    for (let i = 0; i < lista.length; i++) {
      if (stop.current) break;
      const e = lista[i];
      setProgresso({ fatti: i, totale: lista.length, corrente: e.t });
      const asset = { nome: e.nome, ticker: e.t, isin: e.isin, tipo: e.tipo || "ETF", valuta: e.val, mercato: e.borsa, sym_y: e.y, sym_s: e.s, cg: e.cg };
      
      try {
        if (typeof marketData !== "undefined" && marketData.quote) {
          const q = await marketData.quote(asset);
          
          setDati((prev) => ({
            ...prev,
            [e.t]: { ...q, storico: q.storico?.slice(-45) || null }
          }));
          ok++;
        }
      } catch (err) { 
        falliti++; 
        if (!primoErrore) primoErrore = err; 
      }
      
      await new Promise((r) => setTimeout(r, 110));
    }

    setCaricando(false); 
    setProgresso(null);

    if (!ok) {
      setErrore(primoErrore?.suggerimento || primoErrore?.message || "Nessuna fonte ha risposto.");
    } else {
      setErrore(falliti ? `${falliti} strumenti non hanno un prezzo: ${primoErrore?.message || "fonte non disponibile"}` : null);
      notify?.(`${ok} quotazioni caricate${falliti ? ` · ${falliti} senza prezzo` : ""}`);
    }
  }, [lista, notify]);

  useEffect(() => { 
    if (onCaricaReady) onCaricaReady(carica); 
  }, [onCaricaReady, carica]);

  return (
    <div>
      <Card className="p-4 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg text-ink">Mercato</h2>
            <p className="text-xs text-muted mt-0.5">I principali ETF europei con prezzo e andamento a 90 giorni. Aggiungine uno al portafoglio per registrare i tuoi acquisti.</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Input placeholder="Filtra…" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="w-32!" />
            {caricando ? (
              <BtnGhost onClick={() => { stop.current = true; }}>Interrompi</BtnGhost>
            ) : (
              <BtnPrimary onClick={carica}><RefreshCw className="h-4 w-4" aria-hidden="true" />Quotazioni ({lista.length})</BtnPrimary>
            )}
          </div>
        </div>
        {progresso && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-muted mb-1">
              <span>Carico {progresso.corrente}…</span>
              <span className="tabular-nums">{progresso.fatti} / {progresso.totale}</span>
            </div>
            <Meter className="h-1.5" label="Avanzamento del caricamento" max={progresso.totale} segments={[{ key: "fatti", value: progresso.fatti, color: "var(--accent)" }]} />
          </div>
        )}
        {errore && (
          <div className="mt-3 rounded-[10px] border border-warn/40 bg-warn/10 p-3">
            <p className="text-xs text-warn">Nessuna quotazione recuperata.</p>
            <p className="text-xs text-muted mt-0.5">{errore}</p>
            <p className="text-xs text-muted mt-1">Controlla il ponte in Impostazioni: dev'essere un indirizzo che inoltra le richieste, con <code className="text-accent-ink">{"{url}"}</code> al posto della destinazione.</p>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lista.map((e) => {
          const q = dati[e.t];
          const su = (q?.variazione ?? 0) >= 0;
          const gia = posseduti.has((e.isin || e.t).toUpperCase());
          return (
            <Card key={e.t + e.borsa} className="w-full min-w-0 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-muted">{e.t}</span>
                    {gia && <Chip tone="up">in portafoglio</Chip>}
                  </div>
                  <p className="text-sm text-ink truncate mt-0.5">{e.nome}</p>
                  <p className="text-xs text-muted truncate">{[e.isin, e.borsa, e.em].filter(Boolean).join(", ")}</p>
                </div>
                <Sparkline punti={q?.storico} />
              </div>
              <div className="flex items-end justify-between gap-2 mt-3">
                <div>
                  {q ? (
                    <>
                      <p className="font-display text-lg text-ink tabular-nums">{eur(q.prezzo)}</p>
                      <p className={`text-xs tabular-nums ${su ? "text-up" : "text-down"}`}>
                        {q.variazione != null ? `${su ? "+" : "−"}${Math.abs(q.variazione).toFixed(2)}%` : "—"}
                        <span className="text-muted ml-1.5">{q.fonte}</span>
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-muted">{caricando ? "…" : "prezzo non caricato"}</p>
                  )}
                </div>
                <BtnGhost onClick={() => onAggiungi(e, q)}>{gia ? "Nuovo acquisto" : "Aggiungi"}</BtnGhost>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function AssetModal({ open, asset, onClose, onSave }) {
  const [f, setF] = useState(null);
  const [ricerca, setRicerca] = useState("");

  useEffect(() => {
    if (!open) return;

    // Avvolgiamo le chiamate a setState in un setTimeout per evitare il Cascading Render
    const timer = setTimeout(() => {
      const a = asset || {};
      setRicerca("");
      setF({
        id: a.id,
        nome: a.nome || "",
        ticker: a.ticker || "",
        isin: a.isin || "",
        tipo: a.tipo || "ETF",
        mercato: a.mercato || "",
        valuta: a.valuta || "EUR",
        broker: a.broker || "",
        area: a.area || "Globale",
        settore: a.settore || "Diversificato",
        note: a.note || "",
        emittente: a.emittente || "",
        categoria: a.categoria || "",
        sym_y: a.sym_y || "",
        sym_s: a.sym_s || ""
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [open, asset]);

  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const areeList = typeof AREE !== "undefined" ? AREE : [];
  const settoriList = typeof SETTORI !== "undefined" ? SETTORI : [];
  const assetTypesList = typeof ASSET_TYPES !== "undefined" ? ASSET_TYPES : ["ETF", "Azione", "Obbligazione", "Crypto"];

  /* ricerca sul catalogo interno */
  const risultati = ricerca.trim().length >= 2 && typeof marketData !== "undefined" ? marketData.cerca(ricerca) : [];

  const scegli = (e) => {
    setF((x) => ({
      ...x,
      nome: e.nome,
      ticker: e.t,
      isin: e.isin,
      mercato: e.borsa,
      valuta: e.val,
      area: areeList.includes(e.area) ? e.area : "Globale",
      settore: settoriList.includes(e.settore) ? e.settore : "Diversificato",
      tipo: e.tipo || "ETF",
      emittente: e.em,
      categoria: e.cat,
      sym_y: e.y || "",
      sym_s: e.s || ""
    }));
    setRicerca("");
  };

  return (
    <Modal open={open} onClose={onClose} title={f.id ? "Modifica strumento" : "Nuovo strumento"} wide>
      <div className="space-y-3">
        {!f.id && (
          <div className="relative">
            <Label>Cerca lo strumento</Label>
            <Input value={ricerca} onChange={(e) => setRicerca(e.target.value)} placeholder="Scrivi VWCE, SWDA, CSSPX, EIMI, un ISIN o un nome…" />
            {risultati.length > 0 && (
              <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-[10px] border border-edge bg-raised shadow-lg" style={{ animation: "popIn .18s both" }}>
                {risultati.map((e) => (
                  <button key={e.t + e.borsa} onClick={() => scegli(e)} className="w-full flex items-start gap-2 px-3 py-2 text-left hover:bg-field-muted transition-colors border-b border-line last:border-0">
                    <span className="text-xs font-semibold text-accent-ink w-14 shrink-0 mt-0.5">{e.t}</span>
                    <span className="min-w-0 flex-1">
                      <span className="text-sm text-ink block truncate">{e.nome}</span>
                      <span className="text-xs text-muted block truncate">{[e.isin, e.borsa, e.em].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="text-xs text-muted shrink-0 mt-0.5">{e.val}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-xs text-muted mt-1">Oppure compila i campi a mano qui sotto.</p>
          </div>
        )}
        <div><Label>Nome</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Vanguard FTSE All-World" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Ticker</Label><Input value={f.ticker} onChange={(e) => set("ticker", e.target.value.toUpperCase())} placeholder="es. VWCE.DE" /></div>
          <div><Label>ISIN</Label><Input value={f.isin} onChange={(e) => set("isin", e.target.value.toUpperCase())} placeholder="IE00BK5BQT80" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><Label>Tipo</Label><Select value={f.tipo} onChange={(e) => set("tipo", e.target.value)}>{assetTypesList.map((t) => <option key={t}>{t}</option>)}</Select></div>
          <div><Label>Mercato</Label><Input value={f.mercato} onChange={(e) => set("mercato", e.target.value)} placeholder="Xetra" /></div>
          <div><Label>Valuta</Label><Select value={f.valuta} onChange={(e) => set("valuta", e.target.value)}><option>EUR</option></Select></div>
          <div><Label>Broker</Label><Input value={f.broker} onChange={(e) => set("broker", e.target.value)} placeholder="Fineco" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Area</Label><Select value={f.area} onChange={(e) => set("area", e.target.value)}>{areeList.map((a) => <option key={a}>{a}</option>)}</Select></div>
          <div><Label>Settore</Label><Select value={f.settore} onChange={(e) => set("settore", e.target.value)}>{settoriList.map((s2) => <option key={s2}>{s2}</option>)}</Select></div>
        </div>
        <div><Label>Note</Label><Input value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="TER, politica dividendi, strategia…" /></div>
        {(f.emittente || f.categoria) && <p className="text-xs text-muted">{[f.emittente, f.categoria].filter(Boolean).join(", ")}</p>}
        <p className="text-xs text-muted">Scegliendo dall'elenco, i simboli per le quotazioni vengono impostati da soli.</p>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { if (!f.nome.trim()) return; onSave({ ...f, id: f.id || uid(), nome: f.nome.trim() }); }}>{f.id ? "Salva" : "Aggiungi"}</BtnPrimary>
      </div>
    </Modal>
  );
}

function TradeModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <TradeForm key={props.trade?.id || "new"} {...props} /> : null;
}

function TradeForm({ open, trade, assets, data, onClose, onSave }) {
  const [f, setF] = useState(() => {
    const t = trade || {};
    const linked = data?.transactions?.find((x) => x.id === t.linkedTxId);
    return {
      id: t.id,
      assetId: t.assetId || assets?.[0]?.id || "",
      data: t.data || todayISO(),
      tipo: t.tipo || "acquisto",
      quantita: t.quantita ?? "",
      prezzo: t.prezzo ?? "",
      commissioni: t.commissioni ?? "",
      conto: linked?.conto || data?.accounts?.[0]?.id || "",
      note: t.note || ""
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  
  const isBuy = f.tipo === "acquisto";
  const totale = isBuy
    ? (Number(f.quantita) || 0) * (Number(f.prezzo) || 0) + (Number(f.commissioni) || 0)
    : (Number(f.quantita) || 0) * (Number(f.prezzo) || 0) - (Number(f.commissioni) || 0);

  const accsList = data?.accounts || [];
  const assetsList = assets || [];

  return (
    <Modal open={open} onClose={onClose} title={f.id ? "Modifica operazione" : "Nuova operazione"}>
      <div className="space-y-3">
        <Segmented block label="Tipo di operazione" value={f.tipo} onChange={(tipo) => set("tipo", tipo)} options={[{ value: "acquisto", label: "Acquisto" }, { value: "vendita", label: "Vendita" }, { value: "dividendo", label: "Dividendo" }]} />
        <div><Label>Strumento</Label><Select required value={f.assetId} onChange={(e) => set("assetId", e.target.value)}><option value="">Seleziona uno strumento...</option>{assetsList.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>{f.tipo === "dividendo" ? "Quote possedute" : "Quantità"}</Label><Input required type="number" min="0.0001" step="0.0001" value={f.quantita} onChange={(e) => set("quantita", e.target.value)} placeholder="10" /></div>
          <div><Label>{f.tipo === "dividendo" ? "Dividendo per quota" : "Prezzo unitario"}</Label><Input required type="number" min="0" step="0.0001" value={f.prezzo} onChange={(e) => set("prezzo", e.target.value)} placeholder="98,50" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Data</Label><Input required type="date" value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
          <div><Label>Conto</Label><Select value={f.conto} onChange={(e) => set("conto", e.target.value)}>{accsList.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Commissioni</Label><Input type="number" step="0.01" value={f.commissioni} onChange={(e) => set("commissioni", e.target.value)} placeholder="2,95" /></div>
          <div className="flex items-end"><p className="text-xs text-muted">Il conto selezionato verrà usato per registrare automaticamente il movimento di spesa.</p></div>
        </div>
        {totale > 0 && <p className="text-xs text-muted">Totale operazione: <b className="text-ink">{typeof eur !== "undefined" ? eur(totale) : totale}</b></p>}
        <div><Label>Note</Label><Input value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="PAC mensile…" /></div>
      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { const q = Number(f.quantita), p = Number(f.prezzo); if (!(q > 0) || !(p >= 0) || !f.assetId) return; onSave({ ...f, id: f.id || uid(), quantita: q, prezzo: p, commissioni: Number(f.commissioni) || 0 }); }}>{f.id ? "Salva" : "Registra"}</BtnPrimary>
      </div>
    </Modal>
  );
}

