import { useState, useEffect, useRef } from "react";
import { applyQuotes, oldPricesDate, staleQuotes } from "../utils/finance";
import { eur, fmtDate, monthKey, labelMk, todayISO, uid, getCategoryGroups } from "../utils/helpers";
import { PALETTE, SNAPSHOT_AUTO } from "../config/constants";
import { Info, Plus, RefreshCw } from "lucide-react";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, GRID, tinted } from "../components/charts/chartTheme";
import { BtnPrimary, BtnGhost } from "../components/ui/Buttons";
import { Input, Select, Label } from "../components/ui/Forms";
import { Chip, CountEur } from "../components/ui/Typography";
import Modal from "../components/ui/Modal";
import { ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, Area, Line, PieChart, Pie, Cell } from "recharts";
import { usePortfolio } from "../hooks/usePortfolio";
import { AREE, ETF_CATALOG, marketData, SETTORI, pct } from "../services/markets";
import { Spinner } from "../components/ui/Spinner";
import { ChartTip } from "../components/charts/ChartTip";
import { AssetDetail } from "./investimenti/AssetDetail";
import { MercatoPanel } from "./investimenti/MercatoPanel";
import { AssetModal } from "./investimenti/AssetModal";
import { TradeModal } from "./investimenti/TradeModal";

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

  // all'apertura solo le quotazioni vecchie, senza avvisi: chi vuole l'esito tocca il pulsante
  useEffect(() => {
    aggiornaTutti(staleQuotes(pf?.aperte || []), true);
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
              note: SNAPSHOT_AUTO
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

  // un mese si valuta quando è chiuso (l'ultimo giorno compreso), o se ha già una valutazione
  const oggi = new Date();
  const ultimoGiorno = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + 1).getDate() === 1;
  const mesiValutabili = (pf?.timeline || []).map((r) => r.mese)
    .filter((mk) => mk < monthKey(oggi) || ultimoGiorno || (data.portfolioSnapshots || []).some((s) => s.mese === mk));

  const apriValutazione = (mk) => {
    const snapshot = (data.portfolioSnapshots || []).find((s) => s.mese === mk);
    const valore = snapshot?.valore ?? pf?.timeline?.find((r) => r.mese === mk)?.Valore;
    setSnapshotMonth(mk);
    setSnapshotValue(valore ? String(valore).replace(".", ",") : "");
    setSnapshotNote(snapshot?.note || "");
    setSnapshotModalOpen(true);
  };

  const handleTimelineClick = (state) => {
  if (!state) return;

  let itemData = state.activePayload?.[0]?.payload;
  const index = state.activeTooltipIndex ?? state.activeIndex;
  if (!itemData && index != null && filteredTimeline?.[index]) {
    itemData = filteredTimeline[index];
  }

  const mk = itemData?.mese;
  if (!mk) return;
  if (mesiValutabili.includes(mk)) apriValutazione(mk);
  else notify("Il mese in corso si salva da solo l'ultimo giorno, dopo le 18.");
  };

  const delTrade = (id) => {
    const indice = trades.findIndex((t) => t.id === id);
    const op = trades[indice];
    if (!op) return;
    const movimento = data.transactions.find((t) => t.id === op.linkedTxId && !t.deletedAt);
    update((d) => { trashLinkedTx(d, [op]); d.trades = d.trades.filter((t) => t.id !== id); return d; });
    notify("Operazione eliminata", { undo: () => {
      update((d) => {
        if (!d.trades.some((t) => t.id === id)) d.trades.splice(indice, 0, op);
        const tx = movimento && d.transactions.find((t) => t.id === movimento.id);
        if (tx) delete tx.deletedAt;
        return d;
      });
      notify("Operazione ripristinata");
    } });
  };

  const saveManualSnapshot = () => {
    const valore = Number(String(snapshotValue || "").replace(/,/g, "."));
    if (!snapshotMonth || !Number.isFinite(valore) || valore <= 0) {
      notify("Inserisci un valore valido prima di salvare.", { error: true });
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

  async function aggiornaTutti(lista = pf?.aperte, silenzioso = false) {
    if (!lista?.length || !marketData?.quote) return;
    setAggiornando(true);
    let ok = 0; 
    const falliti = [];
    for (const a of lista) {
      try {
        const q = await marketData.quote(a, { forza: true });
        const quotazione = { prezzo: q.prezzo, varGiorno: q.variazione, fonte: q.fonte, ts: new Date().toISOString() };
        update((d) => applyQuotes(d, { [a.id]: quotazione }, todayISO()));
        ok++;
      } catch (e) { 
        falliti.push({ nome: a.nome, motivo: e.message, suggerimento: e.suggerimento }); 
      }
    }
    setAggiornando(false);
    if (silenzioso) return;
    setEsitoAgg(falliti.length ? { ok, falliti } : null);
    notify(falliti.length ? `Quotazioni aggiornate: ${ok}, non riuscite: ${falliti.length}` : `${ok} quotazioni aggiornate`);
  };

  const plTone = (pf?.pl || 0) >= 0 ? "text-up" : "text-down";
  const prezziDel = oldPricesDate(pf?.aperte || [], todayISO());

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Investimenti"
        tabs={<Segmented label="Vista" value={vista} onChange={setVista} options={[{ value: "portafoglio", label: "Portafoglio" }, { value: "mercato", label: "Mercato" }]} />}
        secondary={vista === "portafoglio" && (
          <BtnGhost onClick={() => aggiornaTutti()} disabled={aggiornando || !pf?.aperte?.length}>
            {aggiornando ? <><Spinner />Aggiorno…</> : <><RefreshCw className="h-4 w-4" aria-hidden="true" /><span className="sm:hidden">Aggiorna quotazioni</span><span className="max-sm:hidden">Quotazioni</span></>}
          </BtnGhost>
        )}
        primary={<BtnPrimary onClick={() => setAssetModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo strumento</BtnPrimary>}
      />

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
                  <p className="text-xs text-muted mt-1">{esitoAgg.falliti[0]?.nome}: {esitoAgg.falliti[0]?.suggerimento || esitoAgg.falliti[0]?.motivo}</p>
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
                    onClick={() => setAssetModal({ nome: e.nome, ticker: e.t, isin: e.isin, tipo: "ETF", mercato: e.borsa, valuta: e.val, area: AREE?.includes(e.area) ? e.area : "Globale", settore: SETTORI?.includes(e.settore) ? e.settore : "Diversificato" })}
                    className="px-3 py-2 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted hover:text-ink transition-all"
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
              <Card className="mb-4 p-4 sm:p-6">
                <div className="relative flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted mb-1">Valore del portafoglio</p>
                    <CountEur value={pf?.valore || 0} cls="font-display text-4xl sm:text-5xl text-ink tabular-nums" />
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <Chip tone={(pf?.pl || 0) >= 0 ? "up" : "down"}>{(pf?.pl || 0) >= 0 ? "+" : "−"}{eur(Math.abs(pf?.pl || 0))} ({pct(pf?.plPct || 0)})</Chip>
                      {pf?.varGiorno !== 0 && !prezziDel && <Chip tone={(pf?.varGiorno || 0) >= 0 ? "up" : "down"}>oggi {(pf?.varGiorno || 0) >= 0 ? "+" : "−"}{eur(Math.abs(pf?.varGiorno || 0))}</Chip>}
                    </div>
                    {prezziDel && <p className="mt-2 text-xs text-warn">Prezzi del {fmtDate(prezziDel)}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted">Capitale investito</p>
                    <p className="font-display text-xl text-ink tabular-nums">{eur(pf?.investito || 0)}</p>
                  </div>
                </div>
                {pf?.senzaPrezzi && (
                  <p className="text-xs text-warn mt-4">Alcuni strumenti non hanno un prezzo: aggiorna le quotazioni o inseriscilo a mano dal dettaglio.</p>
                )}
              </Card>

              {/* KPI Cards */}
              <div className="mb-4">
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
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-4">
                <Card className="lg:col-span-3 p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-lg text-ink">Valore e capitale investito</h2>
                      <p className="mt-1 flex gap-3 text-xs text-muted">
                        <span className="flex items-center gap-2"><span aria-hidden="true" className="h-1 w-3 bg-accent" />Valore</span>
                        <span className="flex items-center gap-2"><span aria-hidden="true" className="h-1 w-3 bg-muted" />Capitale investito</span>
                      </p>
                    </div>
                    <Segmented
                      label="Periodo del grafico"
                      className="self-start sm:self-auto"
                      value={chartRange}
                      onChange={setChartRange}
                      options={[{ value: 6, label: "6M", title: "Ultimi 6 mesi" }, { value: 12, label: "1Y", title: "Ultimo anno" }, { value: 36, label: "3Y", title: "Ultimi 3 anni" }, { value: "all", label: "TUTTO", title: "Tutto lo storico" }]}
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
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 flex-1 basis-48 text-xs text-muted">L'ultimo giorno del mese il valore si salva da solo. I mesi passati si registrano o correggono a mano.</p>
                    {mesiValutabili.length > 0 && <BtnGhost onClick={() => apriValutazione(mesiValutabili.at(-1))}>Registra valore del mese</BtnGhost>}
                  </div>
                  {(pf?.portfolioSnapshots || []).length > 0 && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-ink">
                      {pf.portfolioSnapshots.slice(-4).reverse().map((s) => (
                        <button type="button" key={s.mese} onClick={() => apriValutazione(s.mese)} aria-label={`Modifica la valutazione di ${labelMk(s.mese)}`} className="min-w-0 rounded-xl bg-raised border border-line p-2 text-left hover:bg-field-muted">
                          <span className="flex items-center justify-between gap-3">
                            <span>{labelMk(s.mese)}</span>
                            <span className="font-semibold tabular-nums">{eur(s.valore)}</span>
                          </span>
                          <span className="block text-xs text-muted mt-1 truncate">{s.note || "Registrato a mano"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="lg:col-span-2 p-4 sm:p-6">
                  <h2 className="mb-4 font-display text-lg text-ink">Allocazione</h2>
                  <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-stretch gap-3">
                    <div className="h-40 w-full sm:w-1/2 lg:w-full shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={pf?.perAsset || []} dataKey="value" innerRadius="55%" outerRadius="85%" paddingAngle={3} animationDuration={1000}>
                            {(pf?.perAsset || []).map((e, i) => <Cell key={i} style={{ fill: tinted(e.fill) }} stroke="transparent" />)}
                          </Pie>
                          <Tooltip content={<ChartTip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid flex-1 grid-cols-1 gap-y-2 text-sm">
                      {(pf?.perAsset || []).slice(0, 8).map((d) => (
                        <div key={d.name} className="flex items-center justify-between gap-2 min-w-0">
                          <span className="flex items-center gap-2 text-ink truncate"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.fill }} />{d.name}</span>
                          <span className="text-muted tabular-nums shrink-0">{d.peso?.toFixed(0)}%</span>
                        </div>
                      ))}
                      {!pf?.perAsset?.length && <p className="text-muted">Nessuna posizione aperta.</p>}
                    </div>
                  </div>
                </Card>
              </div>

              {/* Posizioni */}
              <Card className="p-4 sm:p-6 mb-4">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <h2 className="font-display text-lg text-ink">Posizioni</h2>
                  <BtnGhost onClick={() => setTradeModal({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuova operazione</BtnGhost>
                </div>
                <div className="space-y-2">
                  {(pf?.posizioni || []).map((p, i) => (
                    <button 
                      key={p.id} 
                      onClick={() => setDettaglio(p.id)}
                      className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-3 text-left transition-colors hover:border-edge hover:bg-field-muted"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink max-[359px]:hidden" style={{ background: PALETTE[i % PALETTE.length] + "40" }}>
                        {(p.ticker || p.nome).slice(0, 4)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-ink break-words">{p.nome}</p>
                        <p className="text-xs text-muted">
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
                      <h2 className="mb-2 text-sm font-semibold text-muted">{titolo}</h2>
                      <div className="space-y-2">
                        {dati.map((d) => (
                          <div key={d.name}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-ink truncate">{d.name}</span>
                              <span className="text-muted tabular-nums">{((d.value / tot) * 100).toFixed(0)}%</span>
                            </div>
                            <Meter className="h-2" label={`${d.name}: ${((d.value / tot) * 100).toFixed(0)}%`} max={tot} segments={[{ key: d.name, value: d.value, color: d.fill }]} />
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
              <Select value={snapshotMonth} onChange={(e) => apriValutazione(e.target.value)}>
                {mesiValutabili.map((mk) => (
                  <option key={mk} value={mk}>{labelMk(mk)}</option>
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
        <div className="modal-actions flex justify-end gap-3 mt-6">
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
          onDelTrade={delTrade}
        />
      )}
    </div>
  );
};
