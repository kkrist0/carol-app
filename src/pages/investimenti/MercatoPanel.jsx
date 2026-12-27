import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { eur } from "../../utils/helpers";
import { RefreshCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Meter } from "../../components/ui/Meter";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input } from "../../components/ui/Forms";
import { Chip } from "../../components/ui/Typography";
import { ETF_CATALOG, marketData } from "../../services/markets";
import Sparkline from "../../components/charts/Sparkline";

export function MercatoPanel({ assets, onAggiungi, notify, onCaricaReady }) {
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
