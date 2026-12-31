import { useEffect, useRef, useState } from "react";
import { countryFlag, countryLabel, geocodingService } from "../../services/geo";
import { BtnGhost } from "../ui/Buttons";
import { Input, Label } from "../ui/Forms";
import { Spinner } from "../ui/Spinner";

/**
 * Campo per scegliere un luogo. Mentre si scrive propone solo le città in archivio; online si cerca con Invio o
 * "Cerca", perché il regolamento di Nominatim vieta la ricerca a ogni lettera.
 * `onScrivi` arriva appena il testo cambia: la scelta di prima non vale più.
 */
export function CampoLuogo({ label, valore = "", onScrivi, onScegli, ...campo }) {
  const [testo, setTesto] = useState(valore);
  const [aperto, setAperto] = useState(false);
  const [online, setOnline] = useState({ q: "", voci: [], errore: false });
  const [cerca, setCerca] = useState(false);
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const q = testo.trim();
  const cercato = q !== "" && online.q === q;
  const trovati = cercato ? online.voci : [];
  const nomi = new Set(trovati.map((p) => p.nome.toLowerCase()));
  const voci = aperto && q.length > 1 ? [...trovati, ...geocodingService.local(q).filter((p) => !nomi.has(p.nome.toLowerCase()))].slice(0, 8) : [];

  const cercaOnline = async () => {
    if (q.length < 2) return;
    ctrl.current?.abort();
    const mio = new AbortController();
    ctrl.current = mio;
    setAperto(true);
    setCerca(true);
    let esito = { q, voci: [], errore: false };
    try {
      esito.voci = await geocodingService.search(q, mio.signal);
    } catch {
      esito.errore = true;
    }
    if (mio.signal.aborted) return;
    setOnline(esito);
    setCerca(false);
  };

  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input {...campo} autoComplete="off" enterKeyHint="search" placeholder="es. Positano, Monte Bianco" value={testo}
            onChange={(e) => { ctrl.current?.abort(); setCerca(false); setTesto(e.target.value); setAperto(true); onScrivi?.(); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); cercaOnline(); } }} />
          {cerca && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"><Spinner /></span>}
        </div>
        <BtnGhost type="button" onClick={cercaOnline} disabled={q.length < 2 || cerca}>Cerca</BtnGhost>
      </div>
      {voci.length > 0 && (
        <ul aria-label="Luoghi trovati" className="mt-1 max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-edge bg-raised">
          {voci.map((p, i) => (
            <li key={`${p.nome}${p.lat}${i}`}>
              <button type="button" onClick={() => { setTesto(p.nome); setAperto(false); onScegli(p); }} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-field-muted">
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
      <div role="status">
        {aperto && !cerca && q.length > 1 && (
          cercato && online.errore ? <p className="mt-1 text-xs text-warn">Ricerca online non raggiungibile: mostro solo le località in archivio.</p>
            : cercato && !voci.length ? <p className="mt-1 text-xs text-muted">Nessun luogo trovato.</p>
              : !cercato && <p className="mt-1 text-xs text-muted">Non c’è? Premi Invio o Cerca per trovarlo online.</p>
        )}
      </div>
    </div>
  );
}
