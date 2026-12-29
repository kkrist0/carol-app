import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, RefreshCw, X } from "lucide-react";
import { countryFlag, countryLabel, haversine, photoService } from "../../services/geo";
import { dayCount, todayISO, uid } from "../../utils/helpers";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { HOME_BASE } from "../../config/constants";
import Modal from "../../components/ui/Modal";
import { ColorPicker } from "../../components/ui/SwatchPicker";
import { Input, Label, Select } from "../../components/ui/Forms";
import { Spinner } from "../../components/ui/Spinner";
import { useAutoCover, usePlaceSearch } from "./luoghi";

/* ---- Editor viaggio con ricerca città (coordinate automatiche) ---- */
export function TripModal({ open, trip, onClose, onSave }) {
  const [f, setF] = useState(null);
  const [cityQ, setCityQ] = useState("");
  const [cityOpen, setCityOpen] = useState(false);
  const [fotoInput, setFotoInput] = useState("");
  const boxRef = useRef(null);
  const [alt, setAlt] = useState([]);
  
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        const t = trip || {};
        setAlt([]);
        setF({ 
          id: t.id, 
          nome: t.nome || "", 
          paese: t.paese || "", 
          citta: t.citta || "", 
          lat: t.lat ?? null, 
          lon: t.lon ?? null,
          partenza: t.partenza || todayISO(), // Ricorda l'import di todayISO()
          ritorno: t.ritorno || todayISO(), 
          persone: t.persone || 1, 
          descrizione: t.descrizione || "",
          colore: t.colore || "#8B9DF9", 
          icona: t.icona || "🗺️", // non si vede più, ma la colonna resta
          cover: t.cover || "", 
          coverAuto: t.coverAuto ?? false,
          foto: [...(t.foto || [])],
          budget: t.budget ?? "", 
          valuta: t.valuta || "EUR", 
          note: t.note || "" 
        });
        setCityQ(t.citta || ""); 
        setFotoInput("");
      }, 0);

      return () => clearTimeout(timer);
    }
  }, [open, trip]);
  useEffect(() => {
    const h = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setCityOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, []);
  /* gli hook devono stare PRIMA di qualsiasi return condizionale */
  const { res: matches, loading: searching, offline: geoOffline } = usePlaceSearch(open && cityOpen ? cityQ : "");
  const [autoCover, setAutoCover] = useState(true);
  
  const { state: coverState, soggetto: coverSoggetto } = useAutoCover(open ? f?.citta : "", f?.paese, f?.lat, f?.lon, open && autoCover, (url) => setF((x) => (x && (!x.cover || x.coverAuto) ? { ...x, cover: url, coverAuto: true } : x)));
  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const pickCity = (p) => { setF((x) => ({ ...x, citta: p.nome, paese: p.paese, lat: p.lat, lon: p.lon })); setCityQ(p.nome); setCityOpen(false); };
  const gg = dayCount(f.partenza, f.ritorno);

  return (
    <Modal open={open} onClose={onClose} title={f.id ? "Modifica viaggio" : "Nuovo viaggio"} wide>
      <div className="space-y-4">
        <div><Label>Nome del viaggio</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Estate in Grecia" /></div>

        <div ref={boxRef} className="relative">
          <Label>Destinazione</Label>
          <div className="relative">
            <Input required data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati."
              value={cityQ} onChange={(e) => { setCityQ(e.target.value); setCityOpen(true); }}
              onFocus={() => { setCityOpen(true); }}
              placeholder="Cerca un luogo… es. Positano, Monte Bianco" />
            {searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"><Spinner /></span>}
          </div>
          {cityOpen && matches.length > 0 && (
            <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-edge bg-raised shadow-raised max-h-64 overflow-y-auto">
              {matches.map((p, i) => (
                <button key={p.nome + p.lat + i} onClick={() => pickCity(p)} className="w-full flex items-start gap-2 px-3 py-2 text-sm text-left hover:bg-field-muted transition-colors border-b border-line last:border-0">
                  <span className="mt-1">{countryFlag(p.paese)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-ink block truncate">{p.nome}</span>
                    <span className="text-xs text-muted block truncate">{p.etichetta || countryLabel(p.paese)}</span>
                  </span>
                  <span className="text-xs text-muted shrink-0 mt-1">{p.tipo}</span>
                </button>
              ))}
            </div>
          )}
          {cityOpen && geoOffline && cityQ.trim().length > 1 && <p className="text-xs text-warn mt-1">Ricerca online non raggiungibile: mostro solo le località in archivio.</p>}
          {f.paese && <p className="text-xs text-muted mt-1">{countryFlag(f.paese)} {countryLabel(f.paese)}{f.lat != null ? `, a ${(haversine(HOME_BASE, [f.lat, f.lon])).toLocaleString("it-IT")} km da casa` : ""}</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di inizio</Label><Input required type="date" value={f.partenza} onChange={(e) => { set("partenza", e.target.value); if (e.target.value > f.ritorno) set("ritorno", e.target.value); }} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di fine</Label><Input required type="date" value={f.ritorno} min={f.partenza} onChange={(e) => set("ritorno", e.target.value)} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Persone</Label><Input type="number" inputMode="numeric" min="1" value={f.persone} onChange={(e) => set("persone", Number(e.target.value) || 1)} /></div>
        </div>
        {gg > 0 && <p className="text-xs text-muted -mt-1">{gg} {gg === 1 ? "giorno" : "giorni"} di viaggio</p>}

        <div className="grid grid-cols-2 gap-4">
          <div><Label>Budget previsto</Label><Input type="number" inputMode="decimal" placeholder="es. 1200" value={f.budget} onChange={(e) => set("budget", e.target.value)} /></div>
          <div><Label>Valuta</Label><Select value={f.valuta} onChange={(e) => set("valuta", e.target.value)}>{["EUR", "USD", "GBP", "CHF", "JPY", "THB", "Altro"].map((v) => <option key={v}>{v}</option>)}</Select></div>
        </div>

        <details open={!!f.id || undefined}>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted hover:text-ink">Altri dettagli: colore, foto, descrizione</summary>
        <div className="space-y-4">
        <div><Label>Colore</Label>
          <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-sm text-muted">Foto di copertina</label>
            <button onClick={() => { setAutoCover((v) => !v); }} className={`text-xs px-2 py-1 rounded-full border transition-all ${autoCover ? "text-accent-ink border-accent bg-accent-soft" : "text-muted border-line"}`}>
              {autoCover ? "automatica" : "manuale"}
            </button>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-24 h-16 rounded-xl overflow-hidden shrink-0 border border-line grid place-items-center" style={{ background: f.colore + "33" }}>
              {coverState === "loading" ? <Spinner size={16} />
                : f.cover ? <img src={f.cover} alt="" className="w-full h-full object-cover" onError={() => set("cover", "")} />
                : <ImageIcon className="h-5 w-5 text-muted" aria-hidden="true" />}
            </div>
            <div className="min-w-0 flex-1">
              <Input placeholder="Incolla un link, oppure lascia fare all'app" value={f.cover} onChange={(e) => setF((x) => ({ ...x, cover: e.target.value, coverAuto: false }))} />
              {f.citta && (
                <button onClick={async () => {
                  const list = alt.length ? alt : await photoService.candidates(f.citta, f.paese, f.lat, f.lon);
                  if (!list.length) return;
                  setAlt(list);
                  const i = (list.indexOf(f.cover) + 1) % list.length;
                  setF((x) => ({ ...x, cover: list[i], coverAuto: true }));
                }} className="mt-2 flex min-h-9 items-center gap-2 text-sm text-accent-ink"><RefreshCw className="h-4 w-4" aria-hidden="true" />Prova un’altra foto</button>
              )}
              <p className="text-xs mt-1 text-muted">
                {coverState === "loading" ? "Cerco una foto della destinazione…"
                  : coverState === "ok" && f.coverAuto ? `${coverSoggetto || "Foto"}, scelta automaticamente`
                  : coverState === "none" ? "Nessuna foto trovata: userò il colore del viaggio"
                  : "Si compila da sola quando scegli la destinazione"}
              </p>
            </div>
          </div>
        </div>
        <div><Label>Album fotografico</Label>
          {f.foto.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {f.foto.map((u, i) => (
                <span key={i} className="relative h-14 w-14 overflow-hidden rounded-lg border border-line">
                  <img src={u} alt="" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.opacity = ".2")} />
                  <button onClick={() => set("foto", f.foto.filter((_, j) => j !== i))} aria-label="Togli la foto" className="theme-dark-surface absolute right-0 top-0 grid h-6 w-6 place-items-center rounded-bl-lg bg-black/70"><X className="h-4 w-4" aria-hidden="true" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Input placeholder="Incolla il link di una foto" value={fotoInput} onChange={(e) => setFotoInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && fotoInput.trim()) { e.preventDefault(); set("foto", [...f.foto, fotoInput.trim()]); setFotoInput(""); } }} />
            <BtnGhost onClick={() => { if (fotoInput.trim()) { set("foto", [...f.foto, fotoInput.trim()]); setFotoInput(""); } }}>Aggiungi</BtnGhost>
          </div>
        </div>

        <div><Label>Descrizione</Label><Input placeholder="Due righe di ricordo…" value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} /></div>
        </div>
        </details>

      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { if (!f.nome.trim() || !f.paese) return; onSave({ ...f, id: f.id || uid(), nome: f.nome.trim(), budget: Number(f.budget) || 0 }); }}>{f.id ? "Salva viaggio" : "Crea viaggio"}</BtnPrimary>
      </div>
    </Modal>
  );
};
