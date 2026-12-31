import { useEffect, useState } from "react";
import { photoService } from "../../services/geo";

/** hook: copertina automatica della destinazione (con override manuale) */
export function useAutoCover(citta, paese, lat, lon, autoAttivo, onFound) {
  const [esito, setEsito] = useState(null); // { chiave, foto } dell'ultima ricerca finita
  const chiave = `${citta}|${paese}|${lat}`;
  useEffect(() => {
    if (!autoAttivo || !citta) return;
    let alive = true;
    photoService.lookup(citta, paese, lat, lon).catch(() => null).then((r) => {
      if (!alive) return;
      const foto = r?.img ? r : null;
      setEsito({ chiave, foto });
      if (foto) onFound(foto.img);
    });
    return () => { alive = false; };
  }, [chiave, autoAttivo]); // eslint-disable-line
  if (!autoAttivo || !citta) return { state: "idle", soggetto: "" };
  if (esito?.chiave !== chiave) return { state: "loading", soggetto: "" };
  return { state: esito.foto ? "ok" : "none", soggetto: esito.foto?.title || "" };
}
