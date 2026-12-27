import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, Image as ImageIcon, LocateFixed, Luggage, Maximize, Minus, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { avanzamentoContinente, COUNTRY_PATHS, countryFlag, countryLabel, countryRegion, geocodingService, geoToXY, haversine, MAP_H, MAP_LAT_BOT, MAP_LAT_TOP, MAP_W, photoService, raggruppaViaggi } from "../services/geo";
import { dayCount, daysTo, ensureTravelCategory, escapeHtml, eur, fmtDate, todayISO, tripStatus, uid } from "../utils/helpers";
import { useTripStats } from "../hooks/useTrips";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { ContaSubito } from "../components/shared/ContaSubito";
import { keptContaDal, trashTrip } from "../utils/finance";
import { Card } from "../components/ui/Card";
import { HOME_BASE, MESI, metodiSpesa } from "../config/constants";
import { Chip, CountEur, EmptyState } from "../components/ui/Typography";
import { createPortal } from "react-dom";
import { Bar, CartesianGrid, Cell, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTip } from "../components/charts/ChartTip";
import Modal from "../components/ui/Modal";
import { ColorPicker } from "../components/ui/SwatchPicker";
import { Input, Label, Select } from "../components/ui/Forms";
import { Spinner } from "../components/ui/Spinner";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { AXIS, CURSOR, GRID } from "../components/charts/chartTheme";

function travelExpenseCategory(transaction, categoriesById) {
  const category = categoriesById[transaction.categoria];
  return {
    nome: transaction.sottocategoria || category?.nome || "Viaggi",
    colore: category?.colore || "#FDBA74",
  };
}

/** hook: copertina automatica della destinazione (con override manuale) */
function useAutoCover(citta, paese, lat, lon, autoAttivo, onFound) {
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
function usePlaceSearch(query) {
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

function Globe3D({ trips, wishlist = [], onSelectTrip, selectedTripId, height = 470, onFallback }) {
  const holder = useRef(null);
  const globeRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [filtro, setFiltro] = useState([]);
  const cbRef = useRef({ onSelectTrip });
  useEffect(() => { cbRef.current.onSelectTrip = onSelectTrip; }, [onSelectTrip]);

  const visibili = useMemo(() => (filtro.length ? trips.filter((t) => filtro.includes(countryRegion(t.paese))) : trips).filter((t) => t.lat || t.lon), [trips, filtro]);

  const marker = useMemo(() => raggruppaViaggi(visibili).map((c) => ({ ...c, tipo: c.trips.every((t) => tripStatus(t) === "futuro") ? "next" : "done" })), [visibili]);

  const wishMarker = useMemo(() => wishlist.filter((w) => (w.lat || w.lon) && (!filtro.length || filtro.includes(countryRegion(w.paese)))).map((w) => ({ id: "w" + w.id, lat: w.lat, lng: w.lon, tipo: "wish", nome: w.nome })), [wishlist, filtro]);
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

  const continenti = useMemo(() => {
    const visitati = new Set(trips.filter((t) => tripStatus(t) !== "futuro").map((t) => t.paese));
    return CONTINENTS.map((nome) => ({ nome, ...avanzamentoContinente(nome, visitati) }));
  }, [trips]);

  /* ---- paesi visitati e in programma ---- */
  useEffect(() => {
    const g = globeRef.current;
    if (status !== "ready" || !g) return;
    const paesi = (futuro) => new Set(visibili.filter((t) => (tripStatus(t) === "futuro") === futuro).map((t) => t.paese));
    g.globeImageUrl(paintGlobe(holder.current, paesi(false), paesi(true), new Set(continenti.filter((c) => c.completo).map((c) => c.nome))));
  }, [visibili, continenti, status]);

  /* ---- segnaposto con il nome della meta ---- */
  useEffect(() => {
    const g = globeRef.current;
    if (status !== "ready" || !g) return;
    g.htmlElementsData(allMarkers)
      .htmlLat("lat").htmlLng("lng").htmlAltitude(0.012)
      .htmlElement((d) => {
        const isSel = d.tipo !== "wish" && d.trips.some((t) => t.id === selectedTripId);
        const many = d.tipo !== "wish" && d.trips.length > 1;
        const nome = d.tipo === "wish" ? d.nome : many ? `${d.trips.length} viaggi` : d.trips[0].citta || countryLabel(d.trips[0].paese);
        const el = document.createElement("div");
        el.style.cssText = "position:relative;width:0;height:0;pointer-events:auto;";
        el.innerHTML = `<button type="button" class="gm gm-${d.tipo}${many ? " gm-many" : ""}${isSel ? " gm-sel" : ""}" aria-label="${escapeHtml(nome)}"><span class="gm-dot">${many ? d.trips.length : ""}</span><span class="gm-label">${escapeHtml(nome)}</span></button>`;
        el.firstElementChild.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (d.tipo === "wish") return;
          const t = d.trips[0];
          globeRef.current?.pointOfView({ lat: t.lat, lng: t.lon, altitude: many ? 1.1 : 1.6 }, 1200);
          cbRef.current.onSelectTrip?.(t);
        });
        return el;
      });
  }, [allMarkers, status, selectedTripId]);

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
    wishMarker.length > 0 && ["Desideri", "border border-dashed border-ink"],
    continenti.some((c) => c.completo) && ["Continente completato", "bg-gold"],
  ].filter(Boolean);

  if (status === "error") return <WorldMap trips={trips} wishlist={wishlist} onSelectTrip={onSelectTrip} onSelectCountry={() => {}} selectedTripId={selectedTripId} height={height} />;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative h-[340px] overflow-hidden rounded-2xl border border-line bg-card sm:h-[470px] lg:h-auto lg:min-h-0 lg:flex-1">
        <div ref={holder} className="absolute inset-x-0 top-0 bottom-8" />

        {status === "loading" && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto rounded-full border-2 border-edge border-t-accent" style={{ animation: "spin 1s linear infinite" }} />
              <p className="text-xs text-muted mt-3">Carico il globo terrestre…</p>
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
                <span key={testo} className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${stile}`} />{testo}</span>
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
            <button key={nome} type="button" aria-pressed={scelto} title={`${visti} di ${tot} paesi visitati${completo ? ": continente completato" : ""}`} onClick={() => toggleCont(nome)} className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-2xl border px-0.5 py-1.5 text-center leading-tight transition-colors ${stile}`}>
              <span className="whitespace-nowrap text-xs min-[360px]:text-sm">{nome}</span>
              <span className={`flex items-center gap-1 whitespace-nowrap text-xs tabular-nums ${completo ? "" : "text-muted"}`}>
                {completo
                  ? <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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

const CONTINENT_COLORS = { Europa: "#38BDF8", Asia: "#FB7185", Africa: "#A78BFA", "Nord America": "#FB923C", "Sud America": "#4ADE80", Oceania: "#F472B6", Antartide: "#94A3B8" };
const CONTINENTS = ["Europa", "Asia", "Africa", "Nord America", "Sud America", "Oceania"];
const CONTINENT_VIEW = { Europa: { lat: 50, lng: 15 }, Asia: { lat: 30, lng: 95 }, Africa: { lat: 5, lng: 20 }, "Nord America": { lat: 40, lng: -100 }, "Sud America": { lat: -18, lng: -60 }, Oceania: { lat: -20, lng: 150 } };
/* tinte terra: ogni continente ha una sua sfumatura, così la mappa si legge a colpo d'occhio */
const CONTINENT_LAND = { Europa: "#1C2A3E", Asia: "#31212D", "Nord America": "#312A1E", "Sud America": "#1E3127", Africa: "#28213A", Oceania: "#301D2F", Antartide: "#1C222E" };
const PIN_PATH = "M0 0c-4.6-6-6.7-8.6-6.7-11.5a6.7 6.7 0 1 1 13.4 0C6.7-8.6 4.6-6 0 0z";

function WorldMap({ trips, wishlist = [], onSelectTrip, onSelectCountry, selectedCountry, selectedTripId, height = 460, showWishlist = true, showLegend = true, compact = false }) {
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [hoverCountry, setHoverCountry] = useState(null);
  const [hoverPin, setHoverPin] = useState(null);
  const [filtro, setFiltro] = useState([]); // continenti attivi ([] = tutti)
  const svgRef = useRef(null);
  const drag = useRef(null);
  const pinch = useRef(null);

  const visibili = useMemo(() => (filtro.length ? trips.filter((t) => filtro.includes(countryRegion(t.paese))) : trips), [trips, filtro]);

  const visited = useMemo(() => {
    const m = {};
    visibili.forEach((t) => { if (t.paese) m[t.paese] = (m[t.paese] || 0) + 1; });
    return m;
  }, [visibili]);

  const clusters = useMemo(() => {
    const soglia = 30 / view.k;
    const out = [];
    visibili.filter((t) => t.lat || t.lon).forEach((t) => {
      const p = geoToXY(t.lat, t.lon);
      const near = out.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < soglia);
      if (near) { near.trips.push(t); near.x = (near.x * (near.trips.length - 1) + p.x) / near.trips.length; near.y = (near.y * (near.trips.length - 1) + p.y) / near.trips.length; }
      else out.push({ x: p.x, y: p.y, trips: [t] });
    });
    return out;
  }, [visibili, view.k]);

  const wishPins = useMemo(() => (showWishlist ? wishlist.filter((w) => w.lat || w.lon).map((w) => ({ ...w, ...geoToXY(w.lat, w.lon) })) : []), [wishlist, showWishlist]);

  const clampView = useCallback((v) => {
    const k = Math.max(1, Math.min(9, v.k));
    const maxX = (MAP_W * (k - 1)) / k, maxY = (MAP_H * (k - 1)) / k;
    return { k, x: Math.max(-maxX, Math.min(0, v.x)), y: Math.max(-maxY, Math.min(0, v.y)) };
  }, []);

  const onWheel = (e) => {
    e.preventDefault();
    const r = svgRef.current.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * (MAP_W / view.k) - view.x;
    const my = ((e.clientY - r.top) / r.height) * (MAP_H / view.k) - view.y;
    setView((v) => {
      const k = Math.max(1, Math.min(9, v.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
      return clampView({ k, x: -(mx - ((e.clientX - r.left) / r.width) * (MAP_W / k)), y: -(my - ((e.clientY - r.top) / r.height) * (MAP_H / k)) });
    });
  };
  const pt = (e) => { const t = e.touches ? e.touches[0] : e; return { x: t.clientX, y: t.clientY }; };
  const onDown = (e) => {
    if (e.touches && e.touches.length === 2) { pinch.current = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), k: view.k }; return; }
    const p = pt(e); drag.current = { sx: p.x, sy: p.y, vx: view.x, vy: view.y, moved: false };
  };
  const onMove = (e) => {
    if (pinch.current && e.touches?.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      setView((v) => clampView({ ...v, k: pinch.current.k * (d / pinch.current.d) })); return;
    }
    if (!drag.current) return;
    const p = pt(e), r = svgRef.current.getBoundingClientRect();
    const dx = ((p.x - drag.current.sx) / r.width) * MAP_W / view.k;
    const dy = ((p.y - drag.current.sy) / r.height) * MAP_H / view.k;
    if (Math.abs(p.x - drag.current.sx) + Math.abs(p.y - drag.current.sy) > 4) drag.current.moved = true;
    setView((v) => clampView({ ...v, x: drag.current.vx + dx, y: drag.current.vy + dy }));
  };
  const onUp = () => { drag.current = null; pinch.current = null; };
  const zoomTo = (lat, lon, k = 4) => { const p = geoToXY(lat, lon); setView(clampView({ k, x: MAP_W / (2 * k) - p.x, y: MAP_H / (2 * k) - p.y })); };
  const reset = () => setView({ x: 0, y: 0, k: 1 });
  const toggleCont = (c) => setFiltro((f) => (f.includes(c) ? f.filter((x) => x !== c) : [...f, c]));

  const vb = `${-view.x} ${-view.y} ${MAP_W / view.k} ${MAP_H / view.k}`;
  const inv = 1 / view.k;

  return (
    <div className="theme-dark-surface relative rounded-2xl overflow-hidden border border-line" style={{ height }}>
      <svg ref={svgRef} viewBox={vb} preserveAspectRatio="xMidYMid slice" className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
        onWheel={onWheel} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}
        onTouchStart={onDown} onTouchMove={onMove} onTouchEnd={onUp}>
        <defs>
          <radialGradient id="ocean" cx="50%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#12233D" /><stop offset="55%" stopColor="#0D1828" /><stop offset="100%" stopColor="#080D16" />
          </radialGradient>
          <filter id="pinGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feDropShadow dx="0" dy="1.6" stdDeviation="1.8" floodColor="#000" floodOpacity="0.6" />
          </filter>
          <filter id="landShade" x="-5%" y="-5%" width="110%" height="110%">
            <feDropShadow dx="0" dy="0.6" stdDeviation="0.8" floodColor="#000" floodOpacity="0.5" />
          </filter>
        </defs>
        <rect x="-200" y="-200" width={MAP_W + 400} height={MAP_H + 400} fill="url(#ocean)" />
        {/* paesi colorati per continente */}
        <g filter="url(#landShade)">
          {Object.entries(COUNTRY_PATHS).map(([nm, d]) => {
            const reg = countryRegion(nm);
            const base = CONTINENT_LAND[reg] || "#232A38";
            const isVisited = !!visited[nm];
            const isSel = selectedCountry === nm;
            const isHover = hoverCountry === nm;
            const accent = CONTINENT_COLORS[reg] || "#8B9DF9";
            return (
              <path key={nm} d={d}
                fill={isSel ? accent + "70" : isVisited ? accent + "3D" : isHover ? accent + "26" : base}
                stroke={isSel || isVisited ? accent + "99" : "rgba(148,163,184,0.14)"}
                strokeWidth={(isSel ? 0.9 : 0.35) * inv}
                style={{ transition: "fill .25s ease, stroke .25s ease", cursor: "pointer" }}
                onMouseEnter={() => setHoverCountry(nm)} onMouseLeave={() => setHoverCountry(null)}
                onClick={() => { if (!drag.current?.moved) onSelectCountry?.(nm); }} />
            );
          })}
        </g>

        {/* wishlist */}
        {wishPins.map((w) => (
          <g key={"w" + w.id} transform={`translate(${w.x} ${w.y}) scale(${inv})`} style={{ pointerEvents: "none" }}>
            <path d={PIN_PATH} fill="none" stroke="#FCD34D" strokeWidth="1.5" strokeDasharray="2.5 2" opacity=".9" />
          </g>
        ))}

        {/* pin viaggi: segnaposto a goccia colorati per continente */}
        {clusters.map((c, i) => {
          const many = c.trips.length > 1;
          const t0 = c.trips[0];
          const reg = countryRegion(t0.paese);
          const col = CONTINENT_COLORS[reg] || "#8B9DF9";
          const hovered = hoverPin === i;
          const active = !many && selectedTripId === t0.id;
          return (
            <g key={i} transform={`translate(${c.x} ${c.y}) scale(${inv})`} style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoverPin(i)} onMouseLeave={() => setHoverPin(null)}
              onClick={(e) => { e.stopPropagation(); if (drag.current?.moved) return; if (many) zoomTo(t0.lat, t0.lon, Math.min(9, view.k * 2.4)); else onSelectTrip?.(t0); }}>
              <ellipse cy="1.5" rx={hovered ? 5 : 3.5} ry="1.5" fill="#000" opacity=".35" style={{ transition: "rx .25s" }} />
              {(active || hovered) && <circle cy="-11" r="12" fill={col} opacity=".16"><animate attributeName="r" values="9;15;9" dur="2.6s" repeatCount="indefinite" /></circle>}
              <g filter="url(#pinGlow)" style={{ transition: "transform .28s cubic-bezier(.22,1,.36,1)", transform: hovered || active ? "translateY(-3px) scale(1.16)" : "none" }}>
                <path d={PIN_PATH} fill={col} stroke="rgba(255,255,255,.85)" strokeWidth=".7" />
                <circle cy="-11.5" r="4.4" fill="rgba(10,13,20,.9)" />
                <text y="-9.8" textAnchor="middle" fontSize={many ? "6" : "5.2"} fill={many ? col : "#fff"} fontWeight="700" style={{ userSelect: "none" }}>{many ? c.trips.length : "•"}</text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* legenda / filtri continenti */}
      {showLegend && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-wrap justify-center gap-1.5 px-2 max-w-[92%]">
          {CONTINENTS.map((c) => {
            const on = !filtro.length || filtro.includes(c);
            return (
              <button key={c} onClick={() => toggleCont(c)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-all ${on ? "text-ink border-edge" : "text-muted border-line opacity-50"}`} style={{ background: on ? "rgba(14,17,26,.85)" : "rgba(14,17,26,.5)", backdropFilter: "blur(10px)" }}>
                <span className="w-2 h-2 rounded-full" style={{ background: CONTINENT_COLORS[c] }} />{c}
              </button>
            );
          })}
        </div>
      )}

      {hoverCountry && (
        <div className="absolute top-3 left-3 px-3 py-1.5 rounded-[10px] text-xs pointer-events-none border border-line" style={{ background: "rgba(14,17,26,.92)", backdropFilter: "blur(12px)", animation: "fadeIn .15s both" }}>
          <span className="mr-1.5">{countryFlag(hoverCountry)}</span>
          <span className="text-ink">{countryLabel(hoverCountry)}</span>
          {visited[hoverCountry] && <span className="ml-2" style={{ color: CONTINENT_COLORS[countryRegion(hoverCountry)] }}>{visited[hoverCountry]} {visited[hoverCountry] === 1 ? "viaggio" : "viaggi"}</span>}
        </div>
      )}

      <div className="absolute top-3 right-3 flex flex-col gap-1.5">
        {[[<Plus key="p" className="mx-auto h-4 w-4" aria-hidden="true" />, () => setView((v) => clampView({ ...v, k: v.k * 1.4 }))], [<Minus key="m" className="mx-auto h-4 w-4" aria-hidden="true" />, () => setView((v) => clampView({ ...v, k: v.k / 1.4 }))], [<Maximize key="f" className="mx-auto h-4 w-4" aria-hidden="true" />, reset]].map(([l, fn], i) => (
          <button key={i} onClick={fn} className="w-8 h-8 rounded-full text-sm text-ink border border-line hover:bg-field-muted hover:text-ink transition-all" style={{ background: "rgba(14,17,26,.85)", backdropFilter: "blur(12px)" }}>{l}</button>
        ))}
      </div>
      {!compact && (
        <div className="absolute bottom-3 left-3 text-xs text-muted pointer-events-none flex gap-3">
          <span>{visibili.length} {visibili.length === 1 ? "viaggio" : "viaggi"}</span>
          {wishPins.length > 0 && <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full border border-warn/40" />da visitare</span>}
        </div>
      )}
    </div>
  );
};

export function ViaggiPage({ data, update, notify, setConfirmDlg, catById }) {
  const [tab, setTab] = useState("mappa");
  const [openTrip, setOpenTrip] = useState(null);
  const [editTrip, setEditTrip] = useState(null);
  const [country, setCountry] = useState(null);
  const [sel, setSel] = useState(null);          // viaggio selezionato nel pannello
  const [wishEdit, setWishEdit] = useState(null);

  const trips = useMemo(() => data.trips || [], [data.trips]);
  const expenses = useMemo(
    () => (data.transactions || []).filter((transaction) => transaction.tripId && !transaction.deletedAt),
    [data.transactions],
  );
  const wishlist = useMemo(() => data.wishlist || [], [data.wishlist]);
  const st = useTripStats(trips, expenses);
  const sorted = useMemo(() => [...trips].sort((a, b) => (b.partenza || "").localeCompare(a.partenza || "")), [trips]);
  const prossimo = useMemo(() => [...trips].filter((t) => tripStatus(t) !== "passato").sort((a, b) => a.partenza.localeCompare(b.partenza))[0], [trips]);
  const annoCorr = String(new Date().getFullYear());
  const quest = useMemo(() => {
    const tAnno = trips.filter((t) => (t.partenza || "").startsWith(annoCorr));
    const spesa = expenses.filter((e) => e.data.startsWith(annoCorr)).reduce((s, e) => s + e.importo, 0);
    return { viaggi: tAnno.length, paesi: new Set(tAnno.filter((t) => tripStatus(t) !== "futuro").map((t) => t.paese)).size, spesa };
  }, [trips, expenses, annoCorr]);

  /* il pannello mostra: viaggio scelto → altrimenti il prossimo → altrimenti l'ultimo */
  const panelTrip = useMemo(() => (sel && trips.find((t) => t.id === sel)) || prossimo || sorted[0] || null, [sel, trips, prossimo, sorted]);

  const vicini = useMemo(() => raggruppaViaggi(trips).find((g) => g.trips.some((t) => t.id === panelTrip?.id))?.trips || [], [trips, panelTrip]);

  const saveTrip = (t) => {
    update((d) => {
      if (!d.trips) d.trips = [];
      const i = d.trips.findIndex((x) => x.id === t.id);
      const savedTrip = { ...t, id: t.id || uid() };
      delete savedTrip.syncFinanza;
      if (i >= 0) d.trips[i] = savedTrip; else d.trips.push(savedTrip);
      return d;
    });
    setEditTrip(null);
    notify(trips.some((x) => x.id === t.id) ? "Viaggio aggiornato" : `"${t.nome}" aggiunto`);
  };
  const removeTrip = (t) => setConfirmDlg({
    msg: `Eliminare il viaggio "${t.nome}" e le sue ${expenses.filter((e) => e.tripId === t.id).length} spese? Le spese vanno nel cestino.`,
    onOk: () => { update((d) => { trashTrip(d, t.id); return d; }); setOpenTrip(null); setSel(null); notify("Viaggio eliminato"); },
  });

  const countryInfo = country ? st.perPaese[country] : null;

  // Logica Modalità Viaggio
  const isTravelMode = data?.settings?.travelMode || false;
  
  const toggleTravelMode = () => {
    update((d) => { d.settings = d.settings || {}; d.settings.travelMode = !isTravelMode; return d; });
    notify(isTravelMode ? "Modalità viaggio disattivata" : "Modalità viaggio attivata");
  };

  // Controlliamo se c'è un viaggio in corso proprio oggi
  const oggi = todayISO();
  const isTripActive = trips.some((t) => t.partenza <= oggi && (!t.ritorno || t.ritorno >= oggi));

  const travelState = !isTravelMode ? "spenta" : isTripActive ? "attiva" : "in attesa";
  const travelStyle = !isTravelMode ? "" : isTripActive ? "!border-up !text-up" : "!border-warn !text-warn";

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Viaggi" wide>
        <Segmented label="Vista" value={tab} onChange={setTab} options={[{ value: "mappa", label: "Mappa" }, { value: "statistiche", label: "Statistiche" }, { value: "wishlist", label: "Desideri" }]} />
        <BtnGhost onClick={toggleTravelMode} aria-pressed={isTravelMode} title={`Modalità viaggio ${travelState}`} className={travelStyle}>
          <Luggage className="h-4 w-4" aria-hidden="true" />{isTravelMode ? `Modalità ${travelState}` : "Modalità viaggio"}
        </BtnGhost>
        <BtnPrimary onClick={() => setEditTrip({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo viaggio</BtnPrimary>
      </PageHeader>

      {tab === "mappa" && (
        <>
          {/* mappa + pannello laterale */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-4 mb-5">
            <Globe3D trips={trips} wishlist={wishlist} selectedTripId={panelTrip?.id} onSelectTrip={(t) => setSel(t.id)} height={typeof window !== "undefined" && window.innerWidth < 640 ? 340 : 470} />
            <TripPanel trip={panelTrip} spesa={panelTrip ? st.speseByTrip[panelTrip.id] || 0 : 0} expenses={expenses} categoriesById={catById} vicini={vicini} onSfoglia={(t) => setSel(t.id)}
              onOpen={() => panelTrip && setOpenTrip(panelTrip)} onNew={() => setEditTrip({})} />
          </div>

          {country && (
            <Card className="p-4 mb-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="font-display text-ink text-lg">{countryFlag(country)} {countryLabel(country)}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full" style={{ background: CONTINENT_COLORS[countryRegion(country)] }} />{countryRegion(country)}</p>
                </div>
                <button onClick={() => setCountry(null)} className="text-xs text-muted hover:text-ink transition-colors">Chiudi</button>
              </div>
              {countryInfo ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                  <div><p className="text-xs text-muted">Viaggi</p><p className="text-ink tabular-nums">{countryInfo.n}</p></div>
                  <div><p className="text-xs text-muted">Spesa totale</p><p className="text-ink tabular-nums">{eur(countryInfo.spesa)}</p></div>
                  <div><p className="text-xs text-muted">Ultima visita</p><p className="text-ink">{fmtDate(countryInfo.ultima)}</p></div>
                  <div><p className="text-xs text-muted">Città</p><p className="text-ink truncate">{[...countryInfo.citta].join(", ") || "—"}</p></div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
                  <p className="text-sm text-muted">Non ci sei ancora stato.</p>
                  <div className="flex gap-2">
                    <BtnGhost onClick={() => { setWishEdit({ paese: country }); setTab("wishlist"); }}>Aggiungi ai desideri</BtnGhost>
                    <BtnPrimary onClick={() => setEditTrip({ paese: country })}>Pianifica viaggio</BtnPrimary>
                  </div>
                </div>
              )}
            </Card>
          )}

          <div className="mb-6">
            <StatGroup
              className="grid-cols-2 lg:grid-cols-5"
              items={[
                { label: "Spesa totale viaggi", value: eur(st.spesaTot), hint: `${eur(quest.spesa)} quest’anno` },
                { label: "Paesi visitati", value: st.paesi, hint: quest.paesi ? `+${quest.paesi} quest’anno` : null },
                { label: "Viaggi totali", value: st.nViaggi, hint: quest.viaggi ? `+${quest.viaggi} quest’anno` : null },
                { label: "Distanza percorsa", value: `${st.km.toLocaleString("it-IT")} km`, hint: `${st.giorni} giorni fuori` },
                { label: "Media a viaggio", value: eur(st.mediaViaggio), hint: `${eur(st.mediaGiorno)} al giorno` },
              ]}
            />
          </div>

          <h2 className="mb-3 font-display text-lg text-ink">I tuoi viaggi</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sorted.map((t) => (
              <TripCard key={t.id} trip={t} spesa={st.speseByTrip[t.id] || 0} active={panelTrip?.id === t.id}
                onOpen={() => setOpenTrip(t)} onHighlight={() => setSel(t.id)} />
            ))}
            <button onClick={() => setEditTrip({})} className="grid min-h-52 place-items-center rounded-2xl border border-dashed border-edge text-muted transition-colors hover:border-accent hover:text-ink">
              <span className="flex flex-col items-center gap-1 text-sm"><Plus className="h-6 w-6" aria-hidden="true" />Nuovo viaggio</span>
            </button>
          </div>
        </>
      )}

      {tab === "statistiche" && <TripStats st={st} trips={trips} expenses={expenses} categoriesById={catById} />}
      {tab === "wishlist" && <Wishlist {...{ data, update, notify, setConfirmDlg, wishEdit, setWishEdit, onConvert: (w) => { setEditTrip({ nome: w.nome, paese: w.paese, citta: w.citta, lat: w.lat, lon: w.lon, budget: w.costo }); setTab("mappa"); } }} />}

      {openTrip && <TripDetail trip={trips.find((x) => x.id === openTrip.id) || openTrip} {...{ data, update, notify, setConfirmDlg, catById }} onClose={() => setOpenTrip(null)} onEdit={() => { setEditTrip(trips.find((x) => x.id === openTrip.id)); setOpenTrip(null); }} onDelete={() => removeTrip(openTrip)} />}
      <TripModal open={!!editTrip} trip={editTrip} onClose={() => setEditTrip(null)} onSave={saveTrip} />
    </div>
  );
};

/* pannello laterale: dettaglio rapido del viaggio selezionato sulla mappa, sempre della stessa altezza */
function TripPanel({ trip, spesa, expenses, categoriesById, vicini, onSfoglia, onOpen, onNew }) {
  const tocco = useRef(null);
  const byCat = useMemo(() => {
    if (!trip) return [];
    const m = {};
    expenses.filter((expense) => expense.tripId === trip.id).forEach((expense) => {
      const category = travelExpenseCategory(expense, categoriesById);
      const current = m[category.nome] || { ...category, value: 0 };
      current.value += expense.importo;
      m[category.nome] = current;
    });
    return Object.values(m).sort((a, b) => b.value - a.value);
  }, [trip, expenses, categoriesById]);

  if (!trip) return (
    <Card className="flex h-[32rem] flex-col items-center justify-center p-5 text-center">
      <p className="text-[15px] text-ink">Nessun viaggio ancora</p>
      <p className="text-xs text-muted mt-1 mb-4">Aggiungi il primo e comincia a riempire la mappa.</p>
      <BtnPrimary onClick={onNew}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo viaggio</BtnPrimary>
    </Card>
  );

  const gg = dayCount(trip.partenza, trip.ritorno);
  const status = tripStatus(trip);
  const mancano = status === "futuro" ? daysTo(trip.partenza) : 0;
  const pct = trip.budget > 0 ? (spesa / trip.budget) * 100 : 0;
  const tot = byCat.reduce((s, c) => s + c.value, 0) || 1;
  const nascoste = byCat.slice(3);
  /* più viaggi sullo stesso segnaposto: frecce, oppure si scorre col dito */
  const posto = vicini.findIndex((t) => t.id === trip.id);
  const sfoglia = (passo) => vicini.length > 1 && onSfoglia(vicini[(posto + passo + vicini.length) % vicini.length]);
  const fineTocco = (e) => {
    if (!tocco.current) return;
    const dx = e.changedTouches[0].clientX - tocco.current.x, dy = e.changedTouches[0].clientY - tocco.current.y;
    tocco.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) sfoglia(dx < 0 ? 1 : -1);
  };

  return (
    <Card className="flex h-[32rem] flex-col overflow-hidden">
      <div className="contents" onTouchStart={(e) => { tocco.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={fineTocco}>
      <div className="theme-dark-surface relative h-32 shrink-0" style={{ background: `linear-gradient(135deg, ${trip.colore}55, transparent), #1e1e21` }}>
        {trip.cover && <img key={trip.cover} src={trip.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" onError={(e) => (e.currentTarget.style.display = "none")} />}
        {status !== "passato" && (
          <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs text-ink">{status === "corso" ? "In corso" : "In programma"}</span>
        )}
        {vicini.length > 1 && (
          <div className="absolute bottom-2 right-2 flex items-center rounded-full bg-black/70 text-ink">
            <button type="button" onClick={() => sfoglia(-1)} aria-label="Viaggio precedente" className="grid h-11 w-11 place-items-center rounded-full"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <span className="text-xs tabular-nums" aria-live="polite">{posto + 1} di {vicini.length}</span>
            <button type="button" onClick={() => sfoglia(1)} aria-label="Viaggio successivo" className="grid h-11 w-11 place-items-center rounded-full"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4">
        <h2 className="flex items-center gap-2 font-display text-lg text-ink"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: CONTINENT_COLORS[countryRegion(trip.paese)] }} /><span className="truncate">{trip.citta || trip.nome}</span></h2>
        <p className="truncate text-sm text-muted">{countryFlag(trip.paese)} {countryLabel(trip.paese)}</p>
        <p className="truncate text-sm text-muted">Dal {fmtDate(trip.partenza)} al {fmtDate(trip.ritorno)}</p>
        <p className={`text-sm ${status === "futuro" ? "text-up" : "text-muted"}`}>{status === "futuro" ? `Tra ${mancano} ${mancano === 1 ? "giorno" : "giorni"}` : status === "corso" ? "In corso" : "Concluso"}</p>

        <div className="mt-3 flex items-baseline justify-between gap-3">
          <CountEur value={spesa} cls={`font-display text-2xl tabular-nums ${pct > 100 ? "text-down" : "text-ink"}`} />
          <span className="text-sm text-muted">{gg} {gg === 1 ? "giorno" : "giorni"}</span>
        </div>
        <div className="mt-2">
          <Meter className="h-1.5" label={trip.budget > 0 ? `${Math.round(pct)}% del budget` : "Nessun budget impostato"} max={trip.budget || 1} segments={trip.budget > 0 ? [{ key: "speso", value: spesa, color: pct > 100 ? "var(--down)" : pct > 80 ? "var(--warn)" : trip.colore }] : []} />
          <p className="mt-1 text-xs text-muted">{trip.budget > 0 ? `${Math.round(pct)}% del budget di ${eur(trip.budget)}` : "Nessun budget impostato"}</p>
        </div>

        <div className="mt-3">
          <p className="text-xs text-muted mb-1.5">Categorie di spesa</p>
          {!byCat.length && <p className="text-xs text-muted">Nessuna spesa registrata.</p>}
          <div className="space-y-1">
            {byCat.slice(0, 3).map((c) => (
              <div key={c.nome} className="flex items-center gap-2 text-xs">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.colore }} />
                <span className="text-ink truncate flex-1">{c.nome}</span>
                <span className="text-muted tabular-nums">{eur(c.value)}</span>
                <span className="text-muted w-9 text-right">{Math.round((c.value / tot) * 100)}%</span>
              </div>
            ))}
          </div>
          {nascoste.length > 0 && <p className="mt-1.5 text-xs text-accent-ink">+ {nascoste.length === 1 ? "1 altra categoria" : `${nascoste.length} altre categorie`} ({eur(nascoste.reduce((s, c) => s + c.value, 0))}) nei dettagli</p>}
        </div>
      </div>
      <div className="shrink-0 p-4 pt-3">
        <BtnGhost onClick={onOpen} className="w-full">Vedi i dettagli</BtnGhost>
      </div>
      </div>
    </Card>
  );
};

const TripCard = memo(function TripCard({ trip, spesa, onOpen, onHighlight, active }) {
  const status = tripStatus(trip);
  const gg = dayCount(trip.partenza, trip.ritorno);
  const over = trip.budget > 0 && spesa > trip.budget;
  const badge = { passato: "Completato", corso: "In corso", futuro: "In programma" }[status];
  const accent = CONTINENT_COLORS[countryRegion(trip.paese)] || trip.colore;
  return (
    <div className={`cursor-pointer overflow-hidden rounded-2xl border bg-card transition-colors hover:border-edge ${active ? "border-accent" : "border-line"}`} onMouseEnter={onHighlight} onClick={onOpen}>
      <div className="theme-dark-surface relative h-32 overflow-hidden" style={{ background: `linear-gradient(135deg, ${trip.colore}55, transparent), #1e1e21` }}>
        {trip.cover && <img src={trip.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" onError={(e) => (e.currentTarget.style.display = "none")} />}
        <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs text-ink">{badge}</span>
      </div>
      <div className="p-3.5">
        <div className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: accent }} />
          <h3 className="truncate text-[15px] font-semibold text-ink">{trip.citta ? `${trip.citta}, ${countryLabel(trip.paese)}` : trip.nome}</h3>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">{fmtDate(trip.partenza)}, {gg} {gg === 1 ? "giorno" : "giorni"}{trip.persone > 1 ? `, ${trip.persone} persone` : ""}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {trip.budget > 0 && <Meter className="h-1.5" label={`${Math.round((spesa / trip.budget) * 100)}% del budget`} max={trip.budget} segments={[{ key: "speso", value: spesa, color: over ? "var(--down)" : accent }]} />}
          </div>
          <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${over ? "text-down" : "text-ink"}`}>{eur(spesa)}</span>
        </div>
      </div>
    </div>
  );
});

/* ---- Mini mappa del dettaglio viaggio: minimal, zoomata sulla destinazione ---- */
function MiniMap({ lat, lon, paese, colore = "#8B9DF9", height = 170 }) {
  const [vbAnim, setVbAnim] = useState(null);
  /* bounding box del paese di destinazione, per inquadrarlo */
  const box = useMemo(() => {
    const d = COUNTRY_PATHS[paese];
    const p = lat != null ? geoToXY(lat, lon) : null;
    if (!d) return p ? { x: p.x - 60, y: p.y - 32, w: 120, h: 64 } : { x: 0, y: 0, w: MAP_W, h: MAP_H };
    const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]);
      y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]);
    }
    /* include sempre il marker e mantiene proporzioni gradevoli */
    if (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const pad = Math.max((x1 - x0) * 0.35, (y1 - y0) * 0.35, 8);
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    let w = x1 - x0, h = y1 - y0;
    const ratio = 16 / 9;
    if (w / h < ratio) { const nw = h * ratio; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / ratio; y0 -= (nh - h) / 2; h = nh; }
    return { x: x0, y: y0, w, h };
  }, [paese, lat, lon]);

  /* zoom cinematico: dalla vista larga alla destinazione */
  useEffect(() => {
    const wide = { x: box.x + box.w / 2 - box.w * 2.6, y: box.y + box.h / 2 - box.h * 2.6, w: box.w * 5.2, h: box.h * 5.2 };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    
    // CASO 1: Animazioni disattivate. Differiamo l'aggiornamento asincrono
    if (reduce) { 
      const timer = setTimeout(() => setVbAnim(box), 0);
      return () => clearTimeout(timer); 
    }
    
    // CASO 2: Animazione cinematica zoom
    const t0 = performance.now(), dur = 1100;
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setVbAnim({ 
        x: wide.x + (box.x - wide.x) * e, 
        y: wide.y + (box.y - wide.y) * e, 
        w: wide.w + (box.w - wide.w) * e, 
        h: wide.h + (box.h - wide.h) * e 
      });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    
    raf = requestAnimationFrame(tick);
    
    return () => cancelAnimationFrame(raf);
  }, [box]);

  const vb = vbAnim || box;
  const pin = lat != null ? geoToXY(lat, lon) : null;
  const scale = vb.w / MAP_W;              // spessore dei bordi proporzionale allo zoom
  const pinScale = Math.max(0.35, vb.h / 105); // marker di dimensione costante a schermo

  return (
    <div className="theme-dark-surface relative rounded-[10px] overflow-hidden border border-line" style={{ height, background: "#0B111C" }}>
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="w-full h-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="mmSea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#101A2B" /><stop offset="100%" stopColor="#0A101A" />
          </linearGradient>
        </defs>
        <rect x={vb.x - 500} y={vb.y - 500} width={vb.w + 1000} height={vb.h + 1000} fill="url(#mmSea)" />
        {/* terre emerse in tinta unica: nessun colore casuale, solo contrasto terra/mare */}
        {Object.entries(COUNTRY_PATHS).map(([nm, d]) => (
          <path key={nm} d={d}
            fill={nm === paese ? colore + "3A" : "rgba(148,163,184,0.10)"}
            stroke={nm === paese ? colore + "AA" : "rgba(148,163,184,0.18)"}
            strokeWidth={(nm === paese ? 1.1 : 0.4) * scale}
            style={{ transition: "fill .5s ease" }} />
        ))}
        {pin && (
          <g transform={`translate(${pin.x} ${pin.y}) scale(${pinScale})`}>
            <circle r="16" fill={colore} opacity=".18"><animate attributeName="r" values="10;22;10" dur="2.8s" repeatCount="indefinite" /><animate attributeName="opacity" values=".3;0;.3" dur="2.8s" repeatCount="indefinite" /></circle>
            <path d={PIN_PATH} fill={colore} stroke="rgba(255,255,255,.9)" strokeWidth=".8" />
            <circle cy="-11.5" r="4.2" fill="rgba(10,13,20,.92)" />
          </g>
        )}
      </svg>
      <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs pointer-events-none" style={{ background: "rgba(10,14,22,.85)", backdropFilter: "blur(10px)" }}>
        <span>{countryFlag(paese)}</span><span className="text-ink">{countryLabel(paese)}</span>
      </div>
    </div>
  );
};

/* ---- Dettaglio viaggio: hero, budget, spese, timeline, galleria ---- */
function TripDetail({ trip, data, update, notify, setConfirmDlg, catById, onClose, onEdit, onDelete }) {
  const [tab, setTab] = useState("panoramica");
  const [expModal, setExpModal] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const expenses = useMemo(() => (data.transactions || [])
    .filter((transaction) => transaction.tripId === trip.id && !transaction.deletedAt)
    .sort((a, b) => b.data.localeCompare(a.data)), [data.transactions, trip.id]);
  const totale = expenses.reduce((s, e) => s + e.importo, 0);
  const gg = dayCount(trip.partenza, trip.ritorno);
  const pct = trip.budget > 0 ? (totale / trip.budget) * 100 : 0;
  const status = tripStatus(trip);

  const byCat = useMemo(() => {
    const m = {};
    expenses.forEach((expense) => {
      const category = travelExpenseCategory(expense, catById);
      const current = m[category.nome] || { name: category.nome, value: 0, fill: category.colore, icona: category.icona };
      current.value += expense.importo;
      m[category.nome] = current;
    });
    return Object.values(m).map((category) => ({ ...category, value: Math.round(category.value) })).sort((a, b) => b.value - a.value);
  }, [expenses, catById]);

  /* timeline: giorni del viaggio con le spese di quel giorno */
  const timeline = useMemo(() => {
    if (!trip.partenza || !gg) return [];
    return Array.from({ length: Math.min(gg, 60) }, (_, i) => {
      const d = new Date(trip.partenza + "T12:00"); d.setDate(d.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const day = expenses.filter((e) => e.data === iso);
      return { n: i + 1, iso, label: d.toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "short" }), spese: day, tot: day.reduce((s, e) => s + e.importo, 0) };
    });
  }, [trip, gg, expenses]);

  /* salva spesa + eventuale registrazione nel bilancio principale */
  const saveExp = (e) => {
    const isNew = !e.id || !expenses.some((x) => x.id === e.id);
    const id = e.id || uid();
    update((d) => {
      const category = ensureTravelCategory(d);
      const index = d.transactions.findIndex((transaction) => transaction.id === id);
      const existing = index >= 0 ? d.transactions[index] : {};
      const transaction = {
        ...existing,
        id,
        tipo: "spesa",
        importo: Number(e.importo),
        data: e.data,
        categoria: category.id,
        sottocategoria: e.sottocategoria || "",
        conto: e.conto,
        metodo: e.metodo,
        note: e.descrizione ? `${trip.nome}: ${e.descrizione}` : trip.nome,
        ricevuta: e.ricevuta || "",
        tags: [...new Set([...(existing.tags || []), "viaggio"])],
        tripId: trip.id,
        contaDal: keptContaDal(e),
      };
      if (index >= 0) d.transactions[index] = transaction;
      else d.transactions.push(transaction);
      d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      return d;
    });
    setExpModal(null);
    notify(isNew ? "Spesa aggiunta al bilancio" : "Spesa aggiornata");
  };

  const delExp = (id) => setConfirmDlg({
    msg: "Spostare questa spesa del viaggio nel cestino?",
    onOk: () => { update((d) => { const tx = d.transactions.find((transaction) => transaction.id === id); if (tx) tx.deletedAt = new Date().toISOString(); return d; }); notify("Spesa spostata nel cestino"); },
  });

  return createPortal(
  <div className="fixed inset-0 z-80 overflow-y-auto" style={{ animation: "fadeIn .2s both" }}>
    <div className="fixed inset-0 bg-black/70 " onClick={onClose} />
    <div
      className="relative mx-auto min-h-full max-w-3xl overflow-hidden rounded-none border-0 border-line bg-card sm:my-8 sm:min-h-0 sm:rounded-3xl sm:border"
      style={{
        animation: "popIn .32s cubic-bezier(.22,1,.36,1) both",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* hero - aggiunta safe area top dinamica per il mobile */}
      <div
        className="theme-dark-surface relative h-48 sm:h-52 md:h-56"
        style={{
          background: `linear-gradient(135deg, ${trip.colore}55, transparent), #1e1e21`,
          paddingTop: "env(safe-area-inset-top, 0px)",
        }}
      >
        {trip.cover && (
          <img
            src={trip.cover}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-75"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,.45) 0%, transparent 40%, rgba(30,30,33,.96))",
          }}
        />

        {/* Pulsante di chiusura posizionato sotto la safe area */}
        <button
          onClick={onClose}
          aria-label="Chiudi"
          className="absolute right-3.5 z-10 grid h-11 w-11 place-items-center rounded-full bg-black/70 text-ink"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Titolo e flag distanziati dalla topbar */}
        <div className="absolute bottom-4 left-5 right-5 z-10">
          <div className="flex items-center gap-2 mb-1">
            {status === "corso" && <Chip tone="up">In corso</Chip>}
            {status === "futuro" && (
              <Chip tone="up">Tra {daysTo(trip.partenza)} giorni</Chip>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl md:text-3xl text-ink truncate">
            {trip.nome}
          </h2>
          <p className="text-xs sm:text-sm text-ink mt-0.5">
            {countryFlag(trip.paese)} {trip.citta ? trip.citta + ", " : ""}
            {countryLabel(trip.paese)}, dal {fmtDate(trip.partenza)} al{" "}
            {fmtDate(trip.ritorno)}
          </p>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="mb-4">
          <StatGroup
            className="grid-cols-1 min-[360px]:grid-cols-3"
            items={[
              { label: "Speso", value: <CountEur value={totale} />, tone: pct > 100 ? "text-down" : "text-ink" },
              { label: "Budget", value: trip.budget > 0 ? eur(trip.budget) : "—" },
              { label: "Al giorno", value: eur(gg ? totale / gg : 0), hint: `${gg} ${gg === 1 ? "giorno" : "giorni"}` },
            ]}
          />
        </div>
        {trip.budget > 0 && (
          <div className="mb-4">
            <Meter label={`${Math.round(pct)}% del budget`} max={trip.budget} segments={[{ key: "speso", value: totale, color: pct > 100 ? "var(--down)" : pct > 80 ? "var(--warn)" : trip.colore }]} />
            <p className={`mt-1 text-sm ${pct > 100 ? "text-down" : "text-muted"}`}>
              {pct > 100 ? `Budget superato di ${eur(totale - trip.budget)}` : `${Math.round(pct)}% usato, restano ${eur(trip.budget - totale)}`}
            </p>
          </div>
        )}

        <Segmented
          block
          label="Sezioni del viaggio"
          className="mb-4 overflow-x-auto"
          value={tab}
          onChange={setTab}
          options={[
            { value: "panoramica", label: "Panoramica" },
            { value: "spese", label: `Spese (${expenses.length})` },
            { value: "timeline", label: "Giorni" },
            { value: "album", label: `Album (${(trip.foto || []).length})` },
          ]}
        />

        {tab === "panoramica" && (
          <div className="space-y-4">
            {trip.descrizione && (
              <p className="text-sm text-ink leading-relaxed">
                {trip.descrizione}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="p-4">
                <h3 className="mb-2 text-sm font-semibold text-muted">Spese per categoria</h3>
                {byCat.length ? (
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={byCat}
                            dataKey="value"
                            innerRadius="52%"
                            outerRadius="88%"
                            paddingAngle={3}
                            animationDuration={900}
                          >
                            {byCat.map((e, i) => (
                              <Cell key={i} fill={e.fill} stroke="transparent" />
                            ))}
                          </Pie>
                          <Tooltip content={<ChartTip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex-1 space-y-1 text-xs max-h-24 overflow-y-auto min-w-0">
                      {byCat.slice(0, 6).map((c) => (
                        <div
                          key={c.name}
                          className="flex justify-between gap-2"
                        >
                          <span className="text-ink truncate">
                            <span aria-hidden="true" className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.fill }} />{c.name}
                          </span>
                          <span className="text-muted tabular-nums">
                            {eur(c.value)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EmptyState text="Nessuna spesa registrata." />
                )}
              </Card>
              <Card className="p-4">
                <h3 className="mb-2 text-sm font-semibold text-muted">Dove</h3>
                <MiniMap
                  lat={trip.lat}
                  lon={trip.lon}
                  paese={trip.paese}
                  colore={trip.colore}
                  height={170}
                />
                <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                  <div>
                    <p className="text-muted">Persone</p>
                    <p className="text-ink">{trip.persone || 1}</p>
                  </div>
                  <div>
                    <p className="text-muted">Distanza (a/r)</p>
                    <p className="text-ink">
                      {trip.lat || trip.lon
                        ? `${(
                            haversine(HOME_BASE, [trip.lat, trip.lon]) * 2
                          ).toLocaleString("it-IT")} km`
                        : "—"}
                    </p>
                  </div>
                </div>
              </Card>
            </div>
            {trip.note && (
              <Card className="p-4">
                <h3 className="mb-1 text-sm font-semibold text-muted">Note</h3>
                <p className="text-sm text-ink whitespace-pre-wrap">
                  {trip.note}
                </p>
              </Card>
            )}
          </div>
        )}

        {tab === "spese" && (
          <div>
            <div className="flex justify-between items-center mb-3">
              <p className="text-xs text-muted">
                {expenses.length} spese, {eur(totale)}
              </p>
              <BtnPrimary onClick={() => setExpModal({})}>
                <Plus className="h-4 w-4" aria-hidden="true" />Spesa
              </BtnPrimary>
            </div>
            <div className="divide-y divide-line">
              {expenses.map((e) => {
                const c = travelExpenseCategory(e, catById);
                return (
                  <div key={e.id} className="flex items-center gap-3 py-2.5">
                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.colore }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] text-ink">{e.note || c.nome}</p>
                      <p className="truncate text-xs text-muted">{[c.nome, fmtDate(e.data), e.metodo].filter(Boolean).join(", ")}</p>
                    </div>
                    <span className="text-[15px] tabular-nums text-ink">{eur(e.importo)}</span>
                    <div className="flex">
                      <button onClick={() => setExpModal(e)} aria-label="Modifica spesa" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-field-muted hover:text-ink"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                      <button onClick={() => delExp(e.id)} aria-label="Elimina spesa" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-down/10 hover:text-down"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                    </div>
                  </div>
                );
              })}
              {expenses.length === 0 && (
                <EmptyState text="Nessuna spesa. Aggiungi voli, hotel, ristoranti…" />
              )}
            </div>
          </div>
        )}

        {tab === "timeline" && (
          <div className="space-y-3">
            {timeline.map((d, i) => (
              <div key={d.iso} className="flex gap-3">
                <div className="flex flex-col items-center shrink-0">
                  <span
                    className="w-8 h-8 rounded-full grid place-items-center text-xs font-semibold"
                    style={{ background: trip.colore + "40", color: "var(--ink)" }}
                  >
                    {d.n}
                  </span>
                  {i < timeline.length - 1 && (
                    <span className="w-px flex-1 bg-field-muted my-1" />
                  )}
                </div>
                <div className="flex-1 pb-2 min-w-0">
                  <div className="flex justify-between items-baseline gap-2">
                    <p className="text-sm text-ink capitalize">{d.label}</p>
                    {d.tot > 0 && (
                      <span className="text-xs text-muted tabular-nums">
                        {eur(d.tot)}
                      </span>
                    )}
                  </div>
                  {d.spese.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {d.spese.map((e) => {
                        const c = travelExpenseCategory(e, catById);
                        return (
                          <span
                            key={e.id}
                            className="rounded-full px-2.5 py-1 text-xs text-ink"
                            style={{ background: c.colore + "33" }}
                          >
                            {e.note || c.nome}, {eur(e.importo)}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-muted mt-0.5">
                      Nessuna spesa registrata
                    </p>
                  )}
                </div>
              </div>
            ))}
            {!timeline.length && (
              <EmptyState text="Imposta le date del viaggio per vedere i giorni del viaggio." />
            )}
          </div>
        )}

        {tab === "album" && (
          <div>
            {(trip.foto || []).length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {trip.foto.map((f, i) => (
                  <button
                    key={i}
                    onClick={() => setLightbox(i)}
                    className="aspect-square rounded-[10px] overflow-hidden border border-line group"
                  >
                    <img
                      src={f}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                      onError={(e) =>
                        (e.currentTarget.parentElement.style.display = "none")
                      }
                    />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState text="Album vuoto. Aggiungi i link delle foto modificando il viaggio." />
            )}
          </div>
        )}

        <div className="modal-actions flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-line">
          <BtnGhost onClick={onEdit}>Modifica</BtnGhost>
          <button
            onClick={onDelete}
            className="min-h-11 px-2 text-sm text-down hover:underline"
          >
            Elimina
          </button>
          <div className="flex-1" />
          <BtnPrimary
            onClick={() => {
              setTab("spese");
              setExpModal({});
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />Spesa
          </BtnPrimary>
        </div>
      </div>
    </div>

    <TripExpenseModal
      open={!!expModal}
      exp={expModal}
      trip={trip}
      accounts={data.accounts}
      categories={data.categories}
      onClose={() => setExpModal(null)}
      onSave={saveExp}
    />
    {lightbox != null && (
      <div
        className="theme-dark-surface fixed inset-0 z-115 bg-black/95 flex items-center justify-center"
        style={{ animation: "fadeIn .2s both" }}
        onClick={() => setLightbox(null)}
      >
        <img
          src={trip.foto[lightbox]}
          alt=""
          className="max-w-[92vw] max-h-[86vh] object-contain rounded-[10px]"
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(
              (l) => (l - 1 + trip.foto.length) % trip.foto.length
            );
          }}
          aria-label="Foto precedente"
          className="absolute left-4 grid h-11 w-11 place-items-center rounded-full bg-field-muted text-ink"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setLightbox((l) => (l + 1) % trip.foto.length);
          }}
          aria-label="Foto successiva"
          className="absolute right-4 grid h-11 w-11 place-items-center rounded-full bg-field-muted text-ink"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="absolute bottom-6 text-xs text-muted">
          {lightbox + 1} / {trip.foto.length}
        </span>
      </div>
    )}
  </div>,
  document.body
);
};

export function TripExpenseModal(props) {
  // montato solo da aperto: i campi non si azzerano se i dati cambiano mentre si scrive
  return props.open ? <TripExpenseForm key={props.exp?.id || "new"} {...props} /> : null;
}

function TripExpenseForm({ open, exp, trip, accounts, categories, onClose, onSave, onDelete }) {
  const travelCategory = categories.find((category) => category.nome.trim().toLowerCase() === "viaggi");
  const subcategories = travelCategory?.sottocategorie || [];
  const [f, setF] = useState(() => {
    return { 
      id: exp?.id, 
      data: exp?.data || (tripStatus(trip) === "futuro" ? trip.partenza : todayISO()),
      sottocategoria: exp?.sottocategoria || "",
      importo: exp?.importo ?? "", 
      descrizione: exp?.note?.replace(`${trip.nome}: `, "") || "",
      metodo: exp?.metodo || metodiSpesa[0],
      conto: exp?.conto || accounts[0]?.id || "", 
      ricevuta: exp?.ricevuta || "",
      contaDal: exp?.contaDal 
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  let metodiAttuali = [...metodiSpesa];
  if (f.metodo && !metodiAttuali.includes(f.metodo)) {
    metodiAttuali.push(f.metodo);
  }

  return (
    <Modal open={open} onClose={onClose} title={exp?.id ? "Modifica spesa" : "Nuova spesa di viaggio"}>
      <div className="space-y-3">
        
        {/* DESCRIZIONE (In cima, come nel TxModal) */}
        <div>
          <Label>Descrizione</Label>
          <Input placeholder="es. Cena al ristorante sul porto" value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} />
        </div>

        {/* IMPORTO E DATA AFFIANCATI */}
        <div className="flex w-full gap-3">
          <div className="flex-1 min-w-0">
            <Label>Importo</Label>
            <Input 
              type="number" 
              inputMode="decimal" 
              step="0.01" 
              min="0.01"
              required
              placeholder="0,00" 
              value={f.importo} 
              onChange={(e) => set("importo", e.target.value)} 
              style={{ width: "100%", minWidth: 0 }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <Label>Data</Label>
            <Input 
              type="date" 
              required
              value={f.data} 
              onChange={(e) => set("data", e.target.value)} 
              style={{ width: "100%", minWidth: 0, paddingLeft: "8px", paddingRight: "8px" }}
            />
          </div>
        </div>

        <ContaSubito data={f.data} value={f.contaDal} onChange={(v) => set("contaDal", v)} />

        {/* CONTO E METODO AFFIANCATI */}
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <Label>Conto</Label>
            <Select required value={f.conto} onChange={(e) => set("conto", e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </Select>
          </div>
          <div className="min-w-0">
            <Label>Metodo</Label>
            <Select value={f.metodo} onChange={(e) => set("metodo", e.target.value)}>
              {metodiAttuali.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </div>
        </div>

        {/* SOTTOCATEGORIA */}
        <div>
          <Label>Sottocategoria di Viaggi</Label>
          <Select value={f.sottocategoria} onChange={(e) => set("sottocategoria", e.target.value)}>
            <option value="">Nessuna sottocategoria</option>
            {subcategories.map((subcategory) => <option key={subcategory} value={subcategory}>{subcategory}</option>)}
          </Select>
          {!travelCategory && <p className="text-xs text-muted mt-1">La categoria Viaggi verrà creata senza sottocategorie.</p>}
        </div>

        {/* LINK RICEVUTA */}
        <div>
          <Label>Link ricevuta</Label>
          <Input placeholder="https://… (facoltativo)" value={f.ricevuta} onChange={(e) => set("ricevuta", e.target.value)} />
        </div>

        <p className="text-xs text-muted">Questa spesa verrà registrata nel bilancio.</p>
      </div>

      {/* SEZIONE PULSANTI BLINDATA PER MOBILE */}
      <div className="modal-actions flex flex-row justify-between items-center mt-6 w-full gap-2">
        <div className="shrink-0">
          {/* Se un domani vorrai passare l'onDelete anche qui, lo spazio è già predisposto! */}
          {exp?.id && onDelete && (
            <button 
              onClick={() => { onDelete(exp.id, () => onClose()); }} 
              className="min-h-11 px-1 text-sm text-down hover:underline"
            >
              Elimina
            </button>
          )}
        </div>
        
        <div className="flex flex-row items-center gap-2 sm:gap-3 shrink-0">
          <BtnGhost onClick={onClose}>Annulla</BtnGhost>
          <BtnPrimary onClick={() => { const v = Number(f.importo); if (v > 0) onSave({ ...f, importo: v }); }}>
            {exp?.id ? "Salva" : "Aggiungi"}
          </BtnPrimary>
        </div>
      </div>
    </Modal>
  );
};

/* ---- Editor viaggio con ricerca città (coordinate automatiche) ---- */
function TripModal({ open, trip, onClose, onSave }) {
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
      <div className="space-y-3">
        <div><Label>Nome del viaggio</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="es. Estate in Grecia" /></div>

        <div ref={boxRef} className="relative">
          <Label>Destinazione (le coordinate sono automatiche)</Label>
          <div className="relative">
            <Input required data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati."
              value={cityQ} onChange={(e) => { setCityQ(e.target.value); setCityOpen(true); }}
              onFocus={() => { setCityOpen(true); }}
              placeholder="Cerca un luogo… es. Positano, Monte Bianco" />
            {searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"><Spinner /></span>}
          </div>
          {cityOpen && matches.length > 0 && (
            <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-[10px] border border-edge bg-raised shadow-lg max-h-64 overflow-y-auto">
              {matches.map((p, i) => (
                <button key={p.nome + p.lat + i} onClick={() => pickCity(p)} className="w-full flex items-start gap-2 px-3 py-2 text-sm text-left hover:bg-field-muted transition-colors border-b border-line last:border-0">
                  <span className="mt-0.5">{countryFlag(p.paese)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-ink block truncate">{p.nome}</span>
                    <span className="text-xs text-muted block truncate">{p.etichetta || countryLabel(p.paese)}</span>
                  </span>
                  <span className="text-xs text-muted shrink-0 mt-0.5">{p.tipo}</span>
                </button>
              ))}
            </div>
          )}
          {cityOpen && geoOffline && cityQ.trim().length > 1 && <p className="text-xs text-warn mt-1">Ricerca online non raggiungibile: mostro solo le località in archivio.</p>}
          {f.paese && <p className="text-xs text-muted mt-1">{countryFlag(f.paese)} {countryLabel(f.paese)}{f.lat != null ? `, a ${(haversine(HOME_BASE, [f.lat, f.lon])).toLocaleString("it-IT")} km da casa` : ""}</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di inizio</Label><Input required type="date" value={f.partenza} onChange={(e) => { set("partenza", e.target.value); if (e.target.value > f.ritorno) set("ritorno", e.target.value); }} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Data di fine</Label><Input required type="date" value={f.ritorno} min={f.partenza} onChange={(e) => set("ritorno", e.target.value)} /></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><Label>Persone</Label><Input type="number" inputMode="numeric" min="1" value={f.persone} onChange={(e) => set("persone", Number(e.target.value) || 1)} /></div>
        </div>
        {gg > 0 && <p className="text-xs text-muted -mt-1">{gg} {gg === 1 ? "giorno" : "giorni"} di viaggio</p>}

        <div className="grid grid-cols-2 gap-3">
          <div><Label>Budget previsto</Label><Input type="number" inputMode="decimal" placeholder="es. 1200" value={f.budget} onChange={(e) => set("budget", e.target.value)} /></div>
          <div><Label>Valuta</Label><Select value={f.valuta} onChange={(e) => set("valuta", e.target.value)}>{["EUR", "USD", "GBP", "CHF", "JPY", "THB", "Altro"].map((v) => <option key={v}>{v}</option>)}</Select></div>
        </div>

        <div><Label>Colore</Label>
          <ColorPicker value={f.colore} onChange={(color) => set("colore", color)} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="text-sm text-muted">Foto di copertina</label>
            <button onClick={() => { setAutoCover((v) => !v); }} className={`text-xs px-2 py-0.5 rounded-full border transition-all ${autoCover ? "text-accent-ink border-accent bg-accent-soft" : "text-muted border-line"}`}>
              {autoCover ? "automatica" : "manuale"}
            </button>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-24 h-16 rounded-[10px] overflow-hidden shrink-0 border border-line grid place-items-center" style={{ background: f.colore + "33" }}>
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
                }} className="mt-1.5 flex min-h-9 items-center gap-1.5 text-sm text-accent-ink"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Prova un’altra foto</button>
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
            <div className="flex flex-wrap gap-1.5 mb-2">
              {f.foto.map((u, i) => (
                <span key={i} className="relative h-14 w-14 overflow-hidden rounded-lg border border-line">
                  <img src={u} alt="" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.opacity = ".2")} />
                  <button onClick={() => set("foto", f.foto.filter((_, j) => j !== i))} aria-label="Togli la foto" className="theme-dark-surface absolute right-0 top-0 grid h-6 w-6 place-items-center rounded-bl-lg bg-black/70"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Input placeholder="Incolla il link di una foto" value={fotoInput} onChange={(e) => setFotoInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && fotoInput.trim()) { set("foto", [...f.foto, fotoInput.trim()]); setFotoInput(""); } }} />
            <BtnGhost onClick={() => { if (fotoInput.trim()) { set("foto", [...f.foto, fotoInput.trim()]); setFotoInput(""); } }}>Aggiungi</BtnGhost>
          </div>
        </div>

        <div><Label>Descrizione</Label><Input placeholder="Due righe di ricordo…" value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} /></div>

      </div>
      <div className="modal-actions flex justify-end gap-3 mt-5">
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary onClick={() => { if (!f.nome.trim() || !f.paese) return; onSave({ ...f, id: f.id || uid(), nome: f.nome.trim(), budget: Number(f.budget) || 0 }); }}>{f.id ? "Salva modifiche" : "Crea viaggio"}</BtnPrimary>
      </div>
    </Modal>
  );
};

/* ---- Statistiche viaggi ---- */
function TripStats({ st, trips, expenses, categoriesById }) {
  const perAnno = useMemo(() => {
    const m = {};
    trips.forEach((t) => { if (!t.partenza) return; const y = t.partenza.slice(0, 4); m[y] = m[y] || { anno: y, Viaggi: 0, Spesa: 0 }; m[y].Viaggi++; });
    expenses.forEach((e) => { const y = e.data.slice(0, 4); if (m[y]) m[y].Spesa += e.importo; });
    return Object.values(m).sort((a, b) => a.anno.localeCompare(b.anno)).map((x) => ({ ...x, Spesa: Math.round(x.Spesa) }));
  }, [trips, expenses]);
  const perCat = useMemo(() => {
    const m = {};
    expenses.forEach((expense) => {
      const category = travelExpenseCategory(expense, categoriesById);
      const current = m[category.nome] || { name: category.nome, value: 0, colore: category.colore, icona: category.icona };
      current.value += expense.importo;
      m[category.nome] = current;
    });
    const arr = Object.values(m).map((category) => ({ ...category, value: Math.round(category.value) })).sort((a, b) => b.value - a.value);
    const max = Math.max(1, ...arr.map((a) => a.value));
    return { arr, max };
  }, [expenses, categoriesById]);
  const perContinente = useMemo(() => {
    const m = {};
    trips.forEach((t) => { const r = countryRegion(t.paese) || "Altro"; m[r] = (m[r] || 0) + 1; });
    return Object.entries(m).map(([k, v]) => ({ name: k, value: v, fill: { Europa: "#8B9DF9", Asia: "#5EEAD4", "Nord America": "#FCA5A5", "Sud America": "#F0ABFC", Africa: "#FDBA74", Oceania: "#86EFAC" }[k] || "#94A3B8" }));
  }, [trips]);

  const cards = [
    { label: "Paese più visitato", value: st.topPaese ? `${countryFlag(st.topPaese[0])} ${countryLabel(st.topPaese[0])}` : "—", hint: st.topPaese && `${st.topPaese[1].n} ${st.topPaese[1].n === 1 ? "viaggio" : "viaggi"}` },
    { label: "Città più visitata", value: st.topCitta ? st.topCitta[0] : "—", hint: st.topCitta && `${st.topCitta[1]} ${st.topCitta[1] === 1 ? "volta" : "volte"}` },
    { label: "Spesa media a viaggio", value: eur(st.mediaViaggio) },
    { label: "Spesa media al giorno", value: eur(st.mediaGiorno) },
    { label: "Mese preferito", value: st.topMese ? MESI[+st.topMese[0]] : "—", hint: st.topMese && `${st.topMese[1]} ${st.topMese[1] === 1 ? "viaggio" : "viaggi"}` },
    { label: "Anno con più viaggi", value: st.topAnno ? st.topAnno[0] : "—", hint: st.topAnno && `${st.topAnno[1]} ${st.topAnno[1] === 1 ? "viaggio" : "viaggi"}` },
    { label: "Voli registrati", value: st.nVoli },
    { label: "Notti in hotel", value: st.nHotel },
  ];

  return (
    <div>
      <div className="mb-5">
        <StatGroup items={cards} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg text-ink">Viaggi e spesa per anno</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={perAnno}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="anno" {...AXIS} />
                <YAxis {...AXIS} width={44} />
                <Tooltip content={<ChartTip />} cursor={CURSOR} />
                <Bar dataKey="Spesa" fill="var(--muted)" radius={[6, 6, 0, 0]} maxBarSize={46} animationDuration={900} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg text-ink">Continenti esplorati</h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="h-40 sm:h-56 w-full sm:w-1/2 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={perContinente} dataKey="value" innerRadius="50%" outerRadius="82%" paddingAngle={4} animationDuration={1000}>{perContinente.map((e, i) => <Cell key={i} fill={e.fill} stroke="transparent" />)}</Pie><Tooltip content={<ChartTip />} /></PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1.5 text-xs flex-1">
              {perContinente.map((c) => (
                <div key={c.name} className="flex justify-between gap-2"><span className="flex items-center gap-1.5 text-ink"><span className="w-2 h-2 rounded-full" style={{ background: c.fill }} />{c.name}</span><span className="text-muted tabular-nums">{c.value}</span></div>
              ))}
              {!perContinente.length && <p className="text-muted">Nessun viaggio.</p>}
            </div>
          </div>
        </Card>
      </div>
      <Card className="p-5 mt-5">
        <h2 className="mb-3 font-display text-lg text-ink">Dove finiscono i soldi in viaggio</h2>
        <div className="space-y-2">
          {perCat.arr.map((c) => (
            <div key={c.name}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{c.name}</span>
                <span className="shrink-0 tabular-nums text-muted">{eur(c.value)}</span>
              </div>
              <Meter label={`${c.name}: ${eur(c.value)}`} max={perCat.max} segments={[{ key: c.name, value: c.value, color: c.colore }]} />
            </div>
          ))}
          {!perCat.arr.length && <EmptyState text="Nessuna spesa di viaggio registrata." />}
        </div>
      </Card>
    </div>
  );
};

function Wishlist({ data, update, notify, setConfirmDlg, wishEdit, setWishEdit, onConvert }) {
  const list = data.wishlist || [];
  const [f, setF] = useState(null);
  const [cityQ, setCityQ] = useState("");
useEffect(() => { 
    if (wishEdit) { 
      const timer = setTimeout(() => {
        setF({ 
          nome: wishEdit.nome || "", 
          paese: wishEdit.paese || "", 
          citta: "", 
          lat: null, 
          lon: null, 
          priorita: "media", 
          costo: "", 
          note: "", 
          link: "", 
          foto: "", 
          ...wishEdit 
        }); 
        setCityQ(wishEdit.citta || ""); 
      }, 0);
      
      return () => clearTimeout(timer);
    } 
  }, [wishEdit]);  const PRIO = { alta: "Priorità alta", media: "Priorità media", bassa: "Priorità bassa" };
  const { res: matches } = usePlaceSearch(cityQ);

  const save = () => {
    if (!f?.nome?.trim() || !f.paese) return;
    update((d) => { if (!d.wishlist) d.wishlist = []; const rec = { ...f, id: f.id || uid(), nome: f.nome.trim(), costo: Number(f.costo) || 0 }; const i = d.wishlist.findIndex((x) => x.id === rec.id); if (i >= 0) d.wishlist[i] = rec; else d.wishlist.push(rec); return d; });
    setWishEdit(null); setF(null); notify("Salvato nei desideri");
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted">{list.length} {list.length === 1 ? "luogo" : "luoghi"} da visitare</p>
        <BtnPrimary onClick={() => setWishEdit({})}><Plus className="h-4 w-4" aria-hidden="true" />Aggiungi</BtnPrimary>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((w) => (
          <Card key={w.id} className="overflow-hidden">
            {w.foto && <div className="h-24 overflow-hidden"><img src={w.foto} alt="" loading="lazy" className="w-full h-full object-cover opacity-80" onError={(e) => (e.currentTarget.parentElement.style.display = "none")} /></div>}
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-ink truncate">{w.nome}</p>
                  <p className="text-xs text-muted truncate">{countryFlag(w.paese)} {w.citta ? w.citta + ", " : ""}{countryLabel(w.paese)}</p>
                </div>
                <span className="shrink-0"><Chip>{PRIO[w.priorita]}</Chip></span>
              </div>
              {w.costo > 0 && <p className="text-xs text-muted mt-2 tabular-nums">Stima: {eur(w.costo)}</p>}
              {w.note && <p className="text-xs text-muted mt-1 line-clamp-2">{w.note}</p>}
              <div className="flex gap-2 mt-3 flex-wrap">
                <BtnPrimary onClick={() => onConvert(w)}>Trasforma in viaggio</BtnPrimary>
                <button onClick={() => { setWishEdit(w); }} className="min-h-11 px-1 text-sm text-muted hover:text-ink">Modifica</button>
                <button onClick={() => setConfirmDlg({ msg: `Rimuovere "${w.nome}" dai desideri?`, onOk: () => update((d) => { d.wishlist = d.wishlist.filter((x) => x.id !== w.id); return d; }) })} className="min-h-11 px-1 text-sm text-muted hover:text-down">Elimina</button>
                {w.link && <a href={w.link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center px-1 text-sm text-accent-ink">Apri il link</a>}
              </div>
            </div>
          </Card>
        ))}
        {!list.length && <Card className="p-6 sm:col-span-2 lg:col-span-3"><EmptyState text="Nessun desiderio. Aggiungi i posti che sogni di visitare." /></Card>}
      </div>

      <Modal open={!!wishEdit} onClose={() => { setWishEdit(null); setF(null); }} title={f?.id ? "Modifica luogo" : "Nuovo luogo da visitare"}>
        {f && (
          <div className="space-y-3">
            <div><Label>Nome</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="es. C.A.R.O.L. boreale in Lapponia" /></div>
            <div className="relative">
              <Label>Destinazione</Label>
              <Input required data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati." value={cityQ} onChange={(e) => setCityQ(e.target.value)} placeholder="Cerca una città…" />
              {matches.length > 0 && cityQ !== f.citta && (
                <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-[10px] border border-edge bg-raised shadow-lg">
                  {matches.map((p, i) => (
                    <button key={p.nome + i} onClick={() => { setF({ ...f, citta: p.nome, paese: p.paese, lat: p.lat, lon: p.lon }); setCityQ(p.nome); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-field-muted transition-colors">
                      <span>{countryFlag(p.paese)}</span><span className="text-ink truncate">{p.nome}</span><span className="text-xs text-muted truncate">{countryLabel(p.paese)}</span>
                    </button>
                  ))}
                </div>
              )}
              {f.paese && <p className="text-xs text-muted mt-1">{countryFlag(f.paese)} {countryLabel(f.paese)}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Priorità</Label><Select value={f.priorita} onChange={(e) => setF({ ...f, priorita: e.target.value })}><option value="alta">Alta</option><option value="media">Media</option><option value="bassa">Bassa</option></Select></div>
              <div><Label>Costo stimato</Label><Input type="number" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} placeholder="es. 1500" /></div>
            </div>
            <div><Label>Foto (link)</Label><Input value={f.foto} onChange={(e) => setF({ ...f, foto: e.target.value })} placeholder="https://…" /></div>
            <div><Label>Link utile</Label><Input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://…" /></div>
            <div><Label>Note</Label><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Periodo migliore, cosa vedere…" /></div>
          </div>
        )}
        <div className="modal-actions flex justify-end gap-3 mt-5">
          <BtnGhost onClick={() => { setWishEdit(null); setF(null); }}>Annulla</BtnGhost>
          <BtnPrimary onClick={save}>Salva</BtnPrimary>
        </div>
      </Modal>
    </div>
  );
};
