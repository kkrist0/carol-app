import { useState, useEffect } from "react";
import { uid } from "../../utils/helpers";
import { BtnPrimary, BtnGhost } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { ASSET_TYPES, AREE, marketData, SETTORI } from "../../services/markets";

export function AssetModal({ open, asset, onClose, onSave }) {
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
