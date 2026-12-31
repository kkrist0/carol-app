import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { countryFlag, countryLabel } from "../../services/geo";
import { RICERCHE } from "../../services/titoli";
import { TIPI, perTipo } from "../../utils/wishlist";
import { uid } from "../../utils/helpers";
import { BtnDanger, BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Input, Label, Select } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { Spinner } from "../../components/ui/Spinner";
import { CreditoTmdb } from "../../components/shared/CreditoTmdb";
import { usePlaceSearch } from "../viaggi/luoghi";

const VUOTA = { tipo: "acquisto", nome: "", priorita: "media", costo: "", note: "", link: "", foto: "", formato: "film", autore: "", anno: "", paese: "", citta: "", lat: null, lon: null };
const TITOLO_NUOVO = { acquisto: "Nuovo acquisto", luogo: "Nuovo viaggio da fare", video: "Nuovo film o serie TV", libro: "Nuovo libro", altro: "Nuova voce" };
const ESEMPIO = { acquisto: "es. Cuffie", luogo: "es. Aurora boreale in Lapponia", video: "es. Dune", libro: "es. Il nome della rosa", altro: "es. Corso di ceramica" };

/** Film, serie e libri mentre si scrive. Per i tipi senza ricerca non parte nulla. */
function useTitoli(tipo, query) {
  const [esito, setEsito] = useState({ chiave: "", voci: [], errore: false });
  const q = query.trim();
  const ricerca = q.length > 1 ? RICERCHE[tipo] : null;
  const chiave = `${tipo}:${q}`;
  useEffect(() => {
    if (!ricerca) return undefined;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      ricerca.cerca(q, ctrl.signal)
        .then((voci) => setEsito({ chiave, voci, errore: false }))
        .catch(() => { if (!ctrl.signal.aborted) setEsito({ chiave, voci: [], errore: true }); });
    }, ricerca.attesa);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [ricerca, q, chiave]);
  const pronto = esito.chiave === chiave;
  return { voci: ricerca && pronto ? esito.voci : [], errore: Boolean(ricerca) && pronto && esito.errore, cerca: Boolean(ricerca) && !pronto, vuoto: Boolean(ricerca) && pronto && !esito.errore && !esito.voci.length };
}

/** Montata solo da aperta. `wish` senza id è una voce nuova. */
export function WishModal({ wish, archiviata, onClose, onSave, onDelete, onRiapri }) {
  const [f, setF] = useState(() => ({
    ...VUOTA,
    // il database restituisce null per i campi vuoti
    ...Object.fromEntries(Object.entries(wish).filter(([, v]) => v != null)),
    costo: wish.costo || "",
  }));
  const [titoloQ, setTitoloQ] = useState("");
  const [cittaQ, setCittaQ] = useState(wish.citta || "");
  const [cittaAperta, setCittaAperta] = useState(false);
  const { voci, errore, cerca, vuoto } = useTitoli(f.tipo, titoloQ);
  const { res: luoghi, loading: cercaLuogo, offline } = usePlaceSearch(f.tipo === "luogo" && cittaAperta ? cittaQ : "");
  const set = (campi) => setF((x) => ({ ...x, ...campi }));

  const scegliTitolo = ({ nome, foto, link, anno, formato, autore }) => {
    set({ nome, foto, link, anno, ...(formato ? { formato } : { autore }) });
    setTitoloQ("");
  };
  const scegliLuogo = (p) => {
    set({ citta: p.nome, paese: p.paese, lat: p.lat, lon: p.lon });
    setCittaQ(p.nome);
    setCittaAperta(false);
  };
  const salva = (e) => {
    e.preventDefault();
    if (!f.nome.trim() || (f.tipo === "luogo" && !f.paese)) return;
    onSave(perTipo({ ...f, id: f.id || uid(), nome: f.nome.trim(), costo: Number(f.costo) || 0 }));
  };

  const titolo = f.tipo === "video" || f.tipo === "libro";
  // per un acquisto il link conta quasi quanto il nome: sta subito sotto
  const acquisto = f.tipo === "acquisto";
  const { campi } = TIPI[f.tipo];
  const campoLink = <Input inputMode="url" value={f.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://…" />;
  return (
    <Modal open onClose={onClose} title={f.id ? "Modifica voce" : TITOLO_NUOVO[f.tipo]}>
      <form onSubmit={salva} noValidate className="space-y-4">
        <div>
          <Label>Tipo</Label>
          <Select value={f.tipo} onChange={(e) => { set({ tipo: e.target.value }); setTitoloQ(""); }}>
            {Object.entries(TIPI).map(([id, t]) => <option key={id} value={id}>{t.nome}</option>)}
          </Select>
        </div>

        <div>
          <Label>{titolo ? "Titolo" : "Nome"}</Label>
          <div className="relative">
            <Input required autoComplete="off" data-modal-invalid={String(!f.nome.trim())} value={f.nome} placeholder={ESEMPIO[f.tipo]}
              onChange={(e) => { set({ nome: e.target.value }); setTitoloQ(e.target.value); }} />
            {cerca && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"><Spinner /></span>}
          </div>
          {voci.length > 0 && (
            <ul aria-label="Risultati" className="mt-1 max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-edge bg-raised">
              {voci.map((v) => (
                <li key={v.chiave}>
                  <button type="button" onClick={() => scegliTitolo(v)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-field-muted">
                    <span className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-field-muted">
                      {v.foto && <img src={v.foto} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />}
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm text-ink">{v.nome}</span>
                      <span className="block truncate text-xs text-muted">{[v.formato === "serie" ? "Serie TV" : v.formato && "Film", v.autore, v.anno].filter(Boolean).join(", ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div role="status">
            {errore && <p className="mt-1 text-xs text-warn">Ricerca non raggiungibile: puoi compilare i campi a mano.</p>}
            {vuoto && <p className="mt-1 text-xs text-muted">Nessun risultato: prova con parole intere, oppure compila a mano.</p>}
          </div>
          {f.tipo === "video" && RICERCHE.video && <div className="mt-2"><CreditoTmdb /></div>}
          {f.tipo === "libro" && <p className="mt-2 text-xs text-muted">Ricerca di Open Library.</p>}
        </div>

        {acquisto && <div><Label>Link per l'acquisto</Label>{campoLink}</div>}

        {f.tipo === "luogo" && (
          <div>
            <Label>Destinazione</Label>
            <div className="relative">
              <Input required autoComplete="off" data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati."
                value={cittaQ} onChange={(e) => { setCittaQ(e.target.value); setCittaAperta(true); set({ citta: "", paese: "", lat: null, lon: null }); }} placeholder="Cerca un luogo…" />
              {cercaLuogo && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"><Spinner /></span>}
            </div>
            {cittaAperta && luoghi.length > 0 && (
              <ul aria-label="Luoghi trovati" className="mt-1 max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-edge bg-raised">
                {luoghi.map((p, i) => (
                  <li key={`${p.nome}${p.lat}${i}`}>
                    <button type="button" onClick={() => scegliLuogo(p)} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-field-muted">
                      <span aria-hidden="true">{countryFlag(p.paese)}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{p.nome}</span>
                        <span className="block truncate text-xs text-muted">{p.etichetta || countryLabel(p.paese)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {cittaAperta && offline && <p className="mt-1 text-xs text-warn">Ricerca online non raggiungibile: mostro solo le località in archivio.</p>}
            {f.paese && <p className="mt-1 text-xs text-muted">{countryFlag(f.paese)} {countryLabel(f.paese)}</p>}
          </div>
        )}

        {titolo && (
          <div className="grid grid-cols-2 gap-4">
            {f.tipo === "video" && <div><Label>Formato</Label><Select value={f.formato} onChange={(e) => set({ formato: e.target.value })}><option value="film">Film</option><option value="serie">Serie TV</option></Select></div>}
            {f.tipo === "libro" && <div><Label>Autore</Label><Input value={f.autore} onChange={(e) => set({ autore: e.target.value })} /></div>}
            <div><Label>Anno</Label><Input inputMode="numeric" pattern="\d{4}" maxLength={4} value={f.anno} onChange={(e) => set({ anno: e.target.value })} placeholder="es. 2021" /></div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div><Label>Priorità</Label><Select value={f.priorita} onChange={(e) => set({ priorita: e.target.value })}><option value="alta">Alta</option><option value="media">Media</option><option value="bassa">Bassa</option></Select></div>
          <div><Label>Costo stimato €</Label><Input type="number" inputMode="decimal" min="0" step="0.01" value={f.costo} onChange={(e) => set({ costo: e.target.value })} placeholder="0,00" /></div>
        </div>
        <div><Label>Note</Label><Input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder={f.tipo === "video" ? "Dove guardarlo, chi te l'ha consigliato…" : ""} /></div>
        {!acquisto && campi.includes("link") && <div><Label>Link utile</Label>{campoLink}</div>}
        {campi.includes("foto") && <div><Label>Cover</Label><Input inputMode="url" value={f.foto} onChange={(e) => set({ foto: e.target.value })} placeholder="Link di un'immagine" /></div>}

        {archiviata && <BtnGhost type="button" onClick={onRiapri} className="w-full">Rimetti in sospeso</BtnGhost>}
        <div className="modal-actions flex justify-end gap-2">
          {f.id && <BtnDanger type="button" onClick={onDelete} className="mr-auto"><Trash2 className="h-4 w-4" aria-hidden="true" />Elimina</BtnDanger>}
          <BtnGhost type="button" onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary type="submit">Salva</BtnPrimary>
        </div>
      </form>
    </Modal>
  );
}
