import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { COUNTRY_PATHS, countryFlag, countryLabel, geoToXY, haversine, MAP_H, MAP_W } from "../../services/geo";
import { dayCount, daysTo, ensureTravelCategory, eur, fmtDate, tripStatus, uid } from "../../utils/helpers";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { keptContaDal } from "../../utils/finance";
import { Card } from "../../components/ui/Card";
import { HOME_BASE } from "../../config/constants";
import { Chip, CountEur, EmptyState } from "../../components/ui/Typography";
import { createPortal } from "react-dom";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChartTip } from "../../components/charts/ChartTip";
import { Segmented } from "../../components/ui/Segmented";
import { StatGroup } from "../../components/ui/StatGroup";
import { Meter } from "../../components/ui/Meter";
import { travelExpenseCategory, PIN_PATH } from "./comune";
import { TripExpenseModal } from "./TripExpenseModal";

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
export function TripDetail({ trip, data, update, notify, setConfirmDlg, catById, onClose, onEdit, onDelete }) {
  const [tab, setTab] = useState("panoramica");
  const [expModal, setExpModal] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const expenses = useMemo(() => (data.transactions || [])
    .filter((transaction) => transaction.tripId === trip.id && transaction.tipo === "spesa" && !transaction.deletedAt)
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
