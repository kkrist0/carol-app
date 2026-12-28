import { useState, useEffect } from "react";
import { eur, fmtDate, axisDate } from "../../utils/helpers";
import { ArrowDownLeft, ArrowUpRight, Coins, Plus, Trash2, X } from "lucide-react";
import { AXIS } from "../../components/charts/chartTheme";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input } from "../../components/ui/Forms";
import { Chip, EmptyState } from "../../components/ui/Typography";
import { ResponsiveContainer, XAxis, YAxis, Tooltip, Area, AreaChart } from "recharts";
import { marketData, pct } from "../../services/markets";
import { createPortal } from "react-dom";
import { Spinner } from "../../components/ui/Spinner";
import { ChartTip } from "../../components/charts/ChartTip";

export function AssetDetail({ pos, onClose, onEdit, onTrade, onPrezzo, onDelete, onDelTrade }) {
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
                  <XAxis dataKey="data" {...AXIS} minTickGap={40} tickFormatter={axisDate(serie[0].data, serie.at(-1).data)} />
                  <YAxis domain={["dataMin", "dataMax"]} hide />
                  <Tooltip content={<ChartTip titolo={fmtDate} />} />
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
