import { useCallback, useMemo, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { COUNTRY_PATHS, countryFlag, countryLabel, countryRegion, geoToXY, MAP_H, MAP_W } from "../../services/geo";
import { CONTINENT_COLORS, CONTINENTS, CONTINENT_LAND, PIN_PATH } from "./comune";

export function WorldMap({ trips, wishlist = [], onSelectTrip, onSelectCountry, selectedCountry, selectedTripId, height = 460, showWishlist = true, showLegend = true, compact = false }) {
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
