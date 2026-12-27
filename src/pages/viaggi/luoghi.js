import { useEffect, useRef, useState } from "react";
import { geocodingService, photoService } from "../../services/geo";

/** hook: copertina automatica della destinazione (con override manuale) */
export function useAutoCover(citta, paese, lat, lon, autoAttivo, onFound) {
  const [state, setState] = useState("idle"); // idle | loading | ok | none
  const [soggetto, setSoggetto] = useState("");
  const lastKey = useRef("");
  useEffect(() => {
    const key = `${citta}|${paese}|${lat}`;
    if (!autoAttivo || !citta || key === lastKey.current) return;
    lastKey.current = key;
    let alive = true;
    setState("loading");
    photoService.lookup(citta, paese, lat, lon)
      .then((r) => { if (!alive) return; if (r?.img) { setState("ok"); setSoggetto(r.title || ""); onFound(r.img); } else setState("none"); })
      .catch(() => alive && setState("none"));
    return () => { alive = false; };
  }, [citta, paese, lat, lon, autoAttivo]); // eslint-disable-line
  return { state, soggetto };
};

/** hook: ricerca luoghi con debounce, annullamento e fallback offline */
export function usePlaceSearch(query) {
  const [res, setRes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const q = (query || "").trim();
    
    // CASO 1: Stringa vuota o troppo corta
    if (q.length < 2) { 
      const timer = setTimeout(() => {
        setRes([]); 
        setLoading(false); 
        setOffline(false); 
      }, 0);
      return () => clearTimeout(timer); 
    }
    
    // CASO 2: Ricerca valida
    const localHits = geocodingService.local(q);
    
    // Aggiornamento asincrono dei risultati locali
    const immediateTimer = setTimeout(() => setRes(localHits), 0);
    
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const remote = await geocodingService.search(q, ctrl.signal);
        const seen = new Set(remote.map((r) => r.nome.toLowerCase()));
        setRes([...remote, ...localHits.filter((l) => !seen.has(l.nome.toLowerCase()))].slice(0, 8));
        setOffline(false);
      } catch (e) {
        if (e.name !== "AbortError") { 
          setOffline(true); 
          setRes(localHits); 
        }
      } finally { 
        setLoading(false); 
      }
    }, 450);
    
    // Pulizia dei timer e delle richieste di rete pendenti
    return () => { 
      clearTimeout(immediateTimer);
      clearTimeout(t); 
      ctrl.abort(); 
    };
  }, [query]);

  return { res, loading, offline };
}
