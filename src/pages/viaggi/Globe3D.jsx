import { useEffect, useMemo, useRef, useState } from "react";
import { Crown, LocateFixed } from "lucide-react";
import { avanzamentoContinente, COUNTRY_PATHS, countryLabel, countryRegion, MAP_H, MAP_LAT_BOT, MAP_LAT_TOP, MAP_W, raggruppaViaggi } from "../../services/geo";
import { escapeHtml, tripStatus } from "../../utils/helpers";
import { CONTINENT_COLORS, CONTINENTS, CONTINENT_VIEW } from "./comune";
import { WorldMap } from "./WorldMap";

/** carica globe.gl una sola volta e lo tiene in cache */
let globeLibPromise = null;

function loadGlobeLib() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.Globe) return Promise.resolve(window.Globe);
  if (globeLibPromise) return globeLibPromise;
  globeLibPromise = new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = "https://unpkg.com/globe.gl@2.46.1/dist/globe.gl.min.js";
    sc.async = true;
    // il browser esegue il file solo se è identico a quello verificato
    sc.integrity = "sha384-fS13P48RBFel+cPUp5960AhzvtEr64LerQ00neZuM+Hi/VDxxemdQnN7IcWPYvPb";
    sc.crossOrigin = "anonymous";
    sc.onload = () => (window.Globe ? res(window.Globe) : rej(new Error("Globe non disponibile")));
    sc.onerror = () => rej(new Error("Impossibile caricare la libreria del globo"));
    document.head.appendChild(sc);
  });
  return globeLibPromise;
};

/** Superficie del globo nei colori del tema, disegnata dai contorni dei paesi (nessuna immagine da scaricare). */
function paintGlobe(el, visitati, inProgramma, completi) {
  const css = getComputedStyle(el);
  const colore = (nome) => css.getPropertyValue(nome).trim();
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = colore("--field-muted");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // i contorni coprono le latitudini da 84 a -58: li riporto sulla sfera intera
  const perGrado = MAP_H / (MAP_LAT_TOP - MAP_LAT_BOT);
  ctx.scale(canvas.width / MAP_W, canvas.height / (180 * perGrado));
  ctx.translate(0, (90 - MAP_LAT_TOP) * perGrado);
  ctx.lineWidth = 0.6;
  for (const [nome, d] of Object.entries(COUNTRY_PATHS)) {
    const path = new Path2D(d);
    ctx.fillStyle = colore("--edge");
    ctx.fill(path);
    const finito = completi.has(countryRegion(nome));
    const intensita = finito ? 1 : visitati.has(nome) ? 0.85 : inProgramma.has(nome) ? 0.35 : 0;
    if (intensita) {
      ctx.globalAlpha = intensita;
      ctx.fillStyle = colore(finito ? "--gold" : "--accent");
      ctx.fill(path);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = colore("--field-muted");
    ctx.stroke(path);
  }
  return canvas.toDataURL();
}

const VISTA_MONDO = { lat: 30, lng: 10, altitude: 2.1 };

const evidenziato = (d, id) => d.tipo !== "wish" && d.trips.some((t) => t.id === id);

export function Globe3D({ trips, wishlist = [], onSelectTrip, onSelectWish, selectedTripId, height = 470, onFallback }) {
  const holder = useRef(null);
  const globeRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [filtro, setFiltro] = useState([]);
  const cbRef = useRef({});
  useEffect(() => { cbRef.current = { onSelectTrip, onSelectWish }; }, [onSelectTrip, onSelectWish]);

  const visibili = useMemo(() => (filtro.length ? trips.filter((t) => filtro.includes(countryRegion(t.paese))) : trips).filter((t) => t.lat || t.lon), [trips, filtro]);

  const continenti = useMemo(() => {
    const visitati = new Set(trips.filter((t) => tripStatus(t) !== "futuro").map((t) => t.paese));
    return CONTINENTS.map((nome) => ({ nome, ...avanzamentoContinente(nome, visitati) }));
  }, [trips]);
  const completi = useMemo(() => new Set(continenti.filter((c) => c.completo).map((c) => c.nome)), [continenti]);

  const marker = useMemo(() => raggruppaViaggi(visibili).map((c) => ({
    ...c,
    tipo: c.trips.every((t) => tripStatus(t) === "futuro") ? "next" : "done",
    oro: c.trips.every((t) => completi.has(countryRegion(t.paese))),
  })), [visibili, completi]);

  const wishMarker = useMemo(() => wishlist.filter((w) => (w.lat || w.lon) && (!filtro.length || filtro.includes(countryRegion(w.paese)))).map((w) => ({ id: "w" + w.id, voce: w.id, lat: w.lat, lng: w.lon, tipo: "wish", nome: w.nome })), [wishlist, filtro]);
  const allMarkers = useMemo(() => [...marker, ...wishMarker], [marker, wishMarker]);

  /* ---- inizializzazione del globo (una sola volta) ---- */
  useEffect(() => {
    let alive = true;

    // FOTOGRAFIAMO IL RIFERIMENTO AL DOM ATTUALE
    const currentHolder = holder.current;

    loadGlobeLib().then((Globe) => {
      if (!alive || !currentHolder) return; // Usiamo currentHolder
      const globe = Globe({ animateIn: false })(currentHolder)
        .backgroundColor("rgba(0,0,0,0)")
        .showAtmosphere(true)
        .atmosphereColor(getComputedStyle(currentHolder).getPropertyValue("--muted").trim())
        .atmosphereAltitude(0.12)
        .pointOfView(VISTA_MONDO, 0);

      globe.controls().enableDamping = true;
      globe.controls().dampingFactor = 0.12;
      globe.controls().minDistance = 130;
      globe.controls().maxDistance = 560;
      globeRef.current = globe;

      /* misura subito e poi di nuovo al frame successivo, quando il layout è assestato */
      const el0 = currentHolder;
      if (el0?.clientWidth) { globe.width(el0.clientWidth); globe.height(el0.clientHeight); }
      requestAnimationFrame(() => {
        const el1 = currentHolder;
        if (globeRef.current && el1?.clientWidth) { globeRef.current.width(el1.clientWidth); globeRef.current.height(el1.clientHeight); }
      });
      setStatus("ready");
    }).catch(() => { if (alive) { setStatus("error"); onFallback?.(); } });

    /* il globo deve seguire esattamente il riquadro che lo contiene, altrimenti
       la tela resta della dimensione iniziale e la Terra appare fuori centro */
    const adatta = () => {
      const g = globeRef.current, el = currentHolder;
      if (!g || !el || !el.clientWidth) return;
      g.width(el.clientWidth);
      g.height(el.clientHeight);
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(adatta) : null;
    if (currentHolder && ro) ro.observe(currentHolder);
    window.addEventListener("resize", adatta);

    return () => {
      alive = false;
      ro?.disconnect();
      window.removeEventListener("resize", adatta);
      try { globeRef.current?._destructor?.(); } catch {
        //ignoriamo le exception
      }

      // USIAMO LA VARIABILE FOTOGRAFATA QUI
      if (currentHolder) currentHolder.innerHTML = "";
      globeRef.current = null;
    };
  }, []); // eslint-disable-line

  /* riallinea le dimensioni a ogni cambio di stato o altezza */
  useEffect(() => {
    const g = globeRef.current, el = holder.current;
    if (status === "ready" && g && el?.clientWidth) { g.width(el.clientWidth); g.height(el.clientHeight); }
  }, [status, height]);

  /* ---- paesi visitati e in programma ---- */
  useEffect(() => {
    const g = globeRef.current;
    if (status !== "ready" || !g) return;
    const paesi = (futuro) => new Set(visibili.filter((t) => (tripStatus(t) === "futuro") === futuro).map((t) => t.paese));
    g.globeImageUrl(paintGlobe(holder.current, paesi(false), paesi(true), completi));
  }, [visibili, completi, status]);

  /* ---- viaggio scelto: cambia solo la classe, ricreare i segnaposto li fa lampeggiare ---- */
  const sceltoRef = useRef(selectedTripId);
  const bottoni = useRef(new Map()); // segnaposto → il suo pulsante
  useEffect(() => {
    sceltoRef.current = selectedTripId;
    for (const [d, bottone] of bottoni.current) bottone.classList.toggle("gm-sel", evidenziato(d, selectedTripId));
  }, [selectedTripId]);

  /* ---- segnaposto con il nome della meta ---- */
  useEffect(() => {
    const g = globeRef.current;
    if (status !== "ready" || !g) return;
    bottoni.current.clear();
    g.htmlElementsData(allMarkers)
      .htmlLat("lat").htmlLng("lng").htmlAltitude(0.012)
      .htmlElement((d) => {
        const isSel = evidenziato(d, sceltoRef.current);
        const many = d.tipo !== "wish" && d.trips.length > 1;
        const nome = d.tipo === "wish" ? d.nome : many ? `${d.trips.length} viaggi` : d.trips[0].citta || countryLabel(d.trips[0].paese);
        const el = document.createElement("div");
        el.style.cssText = "position:relative;width:0;height:0;pointer-events:auto;";
        el.innerHTML = `<button type="button" class="gm gm-${d.tipo}${many ? " gm-many" : ""}${isSel ? " gm-sel" : ""}${d.oro ? " gm-oro" : ""}" aria-label="${escapeHtml(d.tipo === "wish" ? `${nome}, nella Wishlist` : nome)}"><span class="gm-dot">${many ? d.trips.length : ""}</span><span class="gm-label">${escapeHtml(nome)}</span></button>`;
        bottoni.current.set(d, el.firstElementChild);
        el.firstElementChild.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (d.tipo === "wish") { cbRef.current.onSelectWish?.(d.voce); return; }
          const t = d.trips[0];
          globeRef.current?.pointOfView({ lat: t.lat, lng: t.lon, altitude: many ? 1.1 : 1.6 }, 1200);
          cbRef.current.onSelectTrip?.(t);
        });
        return el;
      });
  }, [allMarkers, status]);

  /* ---- vola verso il viaggio in evidenza ---- */
  useEffect(() => {
    const g = globeRef.current;
    if (status !== "ready" || !g || !selectedTripId) return;
    const t = trips.find((x) => x.id === selectedTripId);
    const insieme = marker.find((m) => m.trips.some((x) => x.id === selectedTripId))?.trips.length > 1;
    if (t && (t.lat || t.lon)) g.pointOfView({ lat: t.lat, lng: t.lon, altitude: insieme ? 1.1 : 1.6 }, 1200);
  }, [selectedTripId, status]); // eslint-disable-line

  const toggleCont = (c) => {
    if (!filtro.includes(c)) globeRef.current?.pointOfView({ ...CONTINENT_VIEW[c], altitude: 1.9 }, 1200);
    setFiltro((f) => (f.includes(c) ? f.filter((x) => x !== c) : [...f, c]));
  };
  const legenda = [
    marker.some((m) => m.tipo === "done") && ["Visitati", "bg-accent"],
    marker.some((m) => m.tipo === "next") && ["In programma", "border-2 border-accent"],
    wishMarker.length > 0 && ["Wishlist", "border border-dashed border-ink"],
    continenti.some((c) => c.completo) && ["Continente completato", "bg-gold"],
  ].filter(Boolean);

  if (status === "error") return <WorldMap trips={trips} wishlist={wishlist} onSelectTrip={onSelectTrip} onSelectCountry={() => {}} selectedTripId={selectedTripId} height={height} />;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative h-[340px] overflow-hidden rounded-2xl bg-card shadow-card sm:h-[472px] lg:h-auto lg:min-h-0 lg:flex-1">
        <div ref={holder} className="absolute inset-x-0 top-0 bottom-8" />

        {status === "loading" && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto rounded-full border-2 border-edge border-t-accent" style={{ animation: "spin 1s linear infinite" }} />
              <p className="text-xs text-muted mt-4">Carico il globo terrestre…</p>
            </div>
          </div>
        )}

        {status === "ready" && (
          <>
            <button type="button" onClick={() => globeRef.current?.pointOfView(VISTA_MONDO, 1200)} aria-label="Vista mondo" title="Vista mondo" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-ink hover:bg-field-muted">
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {legenda.map(([testo, stile]) => (
                <span key={testo} className="flex items-center gap-2"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${stile}`} />{testo}</span>
              ))}
            </div>
          </>
        )}
      </div>

      <div role="group" aria-label="Filtra per continente" className="grid grid-cols-3 gap-2 xl:grid-cols-6">
        {continenti.map(({ nome, visti, tot, pct, completo }) => {
          const scelto = filtro.includes(nome);
          const stile = completo ? `border-gold bg-gold text-on-accent ${scelto ? "ring-2 ring-inset ring-on-accent" : ""}` : `text-ink ${scelto ? "border-accent bg-accent-soft" : "border-line bg-card hover:border-edge"}`;
          return (
            <button key={nome} type="button" aria-pressed={scelto} title={`${visti} di ${tot} paesi visitati${completo ? ": continente completato" : ""}`} onClick={() => toggleCont(nome)} className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-2xl border px-1 py-2 text-center leading-tight transition-colors ${stile}`}>
              <span className="whitespace-nowrap text-xs min-[360px]:text-sm">{nome}</span>
              <span className={`flex items-center gap-1 whitespace-nowrap text-xs tabular-nums ${completo ? "" : "text-muted"}`}>
                {completo
                  ? <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  : <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: CONTINENT_COLORS[nome] }} />}
                {pct}%<span className="max-[359px]:hidden"> visitato</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
