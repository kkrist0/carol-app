import { useState } from "react";
import { Image as ImageIcon, RefreshCw, X } from "lucide-react";
import { countryFlag, countryLabel, kmDaCasa, photoService } from "../../services/geo";
import { dayCount, todayISO, uid } from "../../utils/helpers";
import { BtnDanger, BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import Modal from "../../components/ui/Modal";
import { ColorPicker } from "../../components/ui/SwatchPicker";
import { Input, Label } from "../../components/ui/Forms";
import { Spinner } from "../../components/ui/Spinner";
import { CampoLuogo } from "../../components/shared/CampoLuogo";
import { useAutoCover } from "./luoghi";
import { Dettagli } from "../../components/ui/Dettagli";

/* ---- Editor viaggio con ricerca città (coordinate automatiche) ---- */
export function TripModal(props) {
  // montato solo da aperto: ogni volta riparte dal viaggio scelto
  return props.open ? <TripForm {...props} /> : null;
}

function TripForm({ open, trip, casa, onClose, onSave, onDelete }) {
  const [f, setF] = useState(() => {
    const t = trip || {};
    return {
      id: t.id,
      nome: t.nome || "",
      paese: t.paese || "",
      citta: t.citta || "",
      lat: t.lat ?? null,
      lon: t.lon ?? null,
      partenza: t.partenza || todayISO(),
      ritorno: t.ritorno || todayISO(),
      persone: t.persone || 1,
      descrizione: t.descrizione || "",
      colore: t.colore || "#8B9DF9",
      cover: t.cover || "",
      coverAuto: t.coverAuto ?? false,
      foto: [...(t.foto || [])],
      budget: t.budget ?? "",
      note: t.note || "",
    };
  });
  const [fotoInput, setFotoInput] = useState("");
  const [alt, setAlt] = useState([]);
  const [autoCover, setAutoCover] = useState(true);
  const { state: coverState, soggetto: coverSoggetto } = useAutoCover(f.citta, f.paese, f.lat, f.lon, autoCover, (url) => setF((x) => (!x.cover || x.coverAuto ? { ...x, cover: url, coverAuto: true } : x)));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // cambiando meta, una foto trovata per quella di prima non vale più
  const pickCity = (p) => { setF((x) => ({ ...x, citta: p.nome, paese: p.paese, lat: p.lat, lon: p.lon, coverAuto: x.coverAuto || alt.includes(x.cover) })); setAlt([]); };
  const km = kmDaCasa(casa, f);
  // un link incollato ma non ancora aggiunto vale lo stesso
  const nuovaFoto = fotoInput.trim();
  const fotoDoppia = f.foto.includes(nuovaFoto);
  const conNuova = nuovaFoto && !fotoDoppia ? [...f.foto, nuovaFoto] : f.foto;
  const aggiungiFoto = () => { if (fotoDoppia) return; set("foto", conNuova); setFotoInput(""); };
  const gg = dayCount(f.partenza, f.ritorno);

  return (
    <Modal open={open} onClose={onClose} title={f.id ? "Modifica viaggio" : "Nuovo viaggio"} wide>
      <div className="space-y-4">
        <div><Label>Nome del viaggio</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Estate in Grecia" /></div>

        <div>
          <CampoLuogo label="Destinazione" valore={f.citta} required data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati."
            onScrivi={() => setF((x) => ({ ...x, citta: "", paese: "", lat: null, lon: null }))} onScegli={pickCity} />
          {f.paese && <p className="text-xs text-muted mt-1">{countryFlag(f.paese)} {countryLabel(f.paese)}{km != null && `, a ${km.toLocaleString("it-IT")} km da casa`}</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di inizio</Label><Input required type="date" value={f.partenza} onChange={(e) => { set("partenza", e.target.value); if (e.target.value > f.ritorno) set("ritorno", e.target.value); }} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di fine</Label><Input required type="date" value={f.ritorno} min={f.partenza} onChange={(e) => set("ritorno", e.target.value)} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Persone</Label><Input type="number" inputMode="numeric" min="1" value={f.persone} onChange={(e) => set("persone", Number(e.target.value) || 1)} /></div>
        </div>
        {gg > 0 && <p className="text-xs text-muted -mt-1">{gg} {gg === 1 ? "giorno" : "giorni"} di viaggio</p>}

        <div><Label>Budget previsto €</Label><Input type="number" inputMode="decimal" placeholder="es. 1200" value={f.budget} onChange={(e) => set("budget", e.target.value)} /></div>

        <Dettagli label="Altri dettagli: colore, foto, descrizione" open={!!f.id}>
        <div className="space-y-4">
        <div><Label>Colore</Label>
          <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm text-muted">Foto di copertina</span>
            <button type="button" aria-pressed={autoCover} onClick={() => { setAutoCover((v) => !v); }} className={`relative min-h-8 rounded-full border px-3 text-xs transition-colors after:absolute after:-inset-x-1 after:-inset-y-1.5 ${autoCover ? "border-accent bg-accent-soft text-accent-ink" : "border-edge text-muted hover:text-ink"}`}>
              Scelta automatica
            </button>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-24 h-16 rounded-xl overflow-hidden shrink-0 border border-line grid place-items-center" style={{ background: f.colore + "33" }}>
              {coverState === "loading" ? <Spinner size={16} />
                : f.cover ? <img src={f.cover} alt="" className="w-full h-full object-cover" onError={() => set("cover", "")} />
                : <ImageIcon className="h-5 w-5 text-muted" aria-hidden="true" />}
            </div>
            <div className="min-w-0 flex-1">
              <Input aria-label="Link della foto di copertina" placeholder="Incolla un link, oppure lascia fare all'app" value={f.cover} onChange={(e) => setF((x) => ({ ...x, cover: e.target.value, coverAuto: false }))} />
              {f.citta && (
                <button onClick={async () => {
                  const list = alt.length ? alt : await photoService.candidates(f.citta, f.paese, f.lat, f.lon);
                  if (!list.length) return;
                  setAlt(list);
                  const i = (list.indexOf(f.cover) + 1) % list.length;
                  setF((x) => ({ ...x, cover: list[i], coverAuto: false }));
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
            <Input placeholder="Incolla il link di una foto" value={fotoInput} onChange={(e) => setFotoInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && nuovaFoto) { e.preventDefault(); aggiungiFoto(); } }} />
            <BtnGhost onClick={aggiungiFoto}>Aggiungi</BtnGhost>
          </div>
          {fotoDoppia && <p role="status" className="mt-1 text-xs text-warn">Questa foto c'è già.</p>}
        </div>

        <div><Label>Descrizione</Label><Input placeholder="Due righe di ricordo…" value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} /></div>
        </div>
        </Dettagli>

      </div>
      <div className="modal-actions flex justify-end gap-3 mt-6">
        {f.id && <BtnDanger onClick={onDelete} className="mr-auto">Elimina</BtnDanger>}
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { if (!f.nome.trim() || !f.paese) return; onSave({ ...f, foto: conNuova, id: f.id || uid(), nome: f.nome.trim(), budget: Number(f.budget) || 0 }); }}>{f.id ? "Salva viaggio" : "Crea viaggio"}</BtnPrimary>
      </div>
    </Modal>
  );
};
