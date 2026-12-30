import { memo, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Luggage, Plus } from "lucide-react";
import { countryFlag, countryLabel, countryRegion, raggruppaViaggi } from "../services/geo";
import { dayCount, daysTo, eur, fmtDate, todayISO, tripStatus, uid } from "../utils/helpers";
import { useTripStats } from "../hooks/useTrips";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { trashTrip } from "../utils/finance";
import { Card } from "../components/ui/Card";
import { CountEur } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { StatGroup } from "../components/ui/StatGroup";
import { Meter } from "../components/ui/Meter";
import { travelExpenseCategory, CONTINENT_COLORS } from "./viaggi/comune";
import { Globe3D } from "./viaggi/Globe3D";
import { TripDetail } from "./viaggi/TripDetail";
import { TripModal } from "./viaggi/TripModal";
import { TripStats } from "./viaggi/TripStats";
import { Wishlist } from "./viaggi/Wishlist";

export function ViaggiPage({ data, update, notify, setConfirmDlg, catById }) {
  const [tab, setTab] = useState("mappa");
  const [openTrip, setOpenTrip] = useState(null);
  const [editTrip, setEditTrip] = useState(null);
  const [country, setCountry] = useState(null);
  const [sel, setSel] = useState(null);          // viaggio selezionato nel pannello
  const [wishEdit, setWishEdit] = useState(null);

  const trips = useMemo(() => data.trips || [], [data.trips]);
  const expenses = useMemo(
    () => (data.transactions || []).filter((transaction) => transaction.tripId && transaction.tipo === "spesa" && !transaction.deletedAt),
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
    title: "Eliminare il viaggio?",
    ok: "Elimina viaggio",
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
      <PageHeader
        title="Viaggi"
        tabs={<Segmented label="Vista" value={tab} onChange={setTab} options={[{ value: "mappa", label: "Mappa" }, { value: "statistiche", label: "Statistiche" }, { value: "wishlist", label: "Desideri" }]} />}
        secondary={
          <BtnGhost onClick={toggleTravelMode} aria-pressed={isTravelMode} title={`Modalità viaggio ${travelState}`} className={travelStyle}>
            <Luggage className="h-4 w-4" aria-hidden="true" />{isTravelMode ? `Modalità ${travelState}` : "Modalità viaggio"}
          </BtnGhost>
        }
        primary={<BtnPrimary onClick={() => setEditTrip({})}><Plus className="h-4 w-4" aria-hidden="true" />Nuovo viaggio</BtnPrimary>}
      />
      <p className="mb-4 text-xs text-muted max-sm:-mt-2">Con la modalità viaggio, mentre sei via il tasto + registra la spesa sul viaggio in corso.</p>

      {tab === "mappa" && (
        <>
          {/* mappa + pannello laterale */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-4 mb-4">
            <Globe3D trips={trips} wishlist={wishlist} selectedTripId={panelTrip?.id} onSelectTrip={(t) => setSel(t.id)} height={typeof window !== "undefined" && window.innerWidth < 640 ? 340 : 470} />
            <TripPanel trip={panelTrip} spesa={panelTrip ? st.speseByTrip[panelTrip.id] || 0 : 0} expenses={expenses} categoriesById={catById} vicini={vicini} onSfoglia={(t) => setSel(t.id)}
              onOpen={() => panelTrip && setOpenTrip(panelTrip)} onNew={() => setEditTrip({})} />
          </div>

          {country && (
            <Card className="p-4 mb-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="font-display text-ink text-lg">{countryFlag(country)} {countryLabel(country)}</p>
                  <p className="flex items-center gap-2 text-xs text-muted"><span className="h-2 w-2 rounded-full" style={{ background: CONTINENT_COLORS[countryRegion(country)] }} />{countryRegion(country)}</p>
                </div>
                <button onClick={() => setCountry(null)} className="text-xs text-muted hover:text-ink transition-colors">Chiudi</button>
              </div>
              {countryInfo ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
                  <div><p className="text-xs text-muted">Viaggi</p><p className="text-ink tabular-nums">{countryInfo.n}</p></div>
                  <div><p className="text-xs text-muted">Spesa totale</p><p className="text-ink tabular-nums">{eur(countryInfo.spesa)}</p></div>
                  <div><p className="text-xs text-muted">Ultima visita</p><p className="text-ink">{fmtDate(countryInfo.ultima)}</p></div>
                  <div><p className="text-xs text-muted">Città</p><p className="text-ink truncate">{[...countryInfo.citta].join(", ") || "—"}</p></div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 mt-4 flex-wrap">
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
                { label: "Viaggi fatti", value: st.nViaggi, hint: quest.viaggi ? `+${quest.viaggi} quest’anno` : null },
                { label: "Distanza percorsa", value: `${st.km.toLocaleString("it-IT")} km`, hint: `${st.giorni} giorni fuori` },
                { label: "Media a viaggio", value: eur(st.mediaViaggio), hint: `${eur(st.mediaGiorno)} al giorno` },
              ]}
            />
          </div>

          <h2 className="mb-4 font-display text-lg text-ink">I tuoi viaggi</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sorted.map((t) => (
              <TripCard key={t.id} trip={t} spesa={st.speseByTrip[t.id] || 0} speso={eur(st.speseByTrip[t.id] || 0)} active={panelTrip?.id === t.id}
                onOpen={() => setOpenTrip(t)} onHighlight={() => setSel(t.id)} />
            ))}
            <button onClick={() => setEditTrip({})} className="grid min-h-28 place-items-center rounded-2xl border border-dashed border-edge text-muted transition-colors hover:border-accent hover:text-ink">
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
    <Card className="flex h-[32rem] flex-col items-center justify-center p-4 sm:p-6 text-center">
      <p className="text-body text-ink">Nessun viaggio ancora</p>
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
      <div className={`theme-dark-surface relative shrink-0 ${trip.cover ? "h-32" : "h-14"}`} style={{ background: `linear-gradient(135deg, ${trip.colore}55, transparent), #1e1e21` }}>
        {trip.cover && <img key={trip.cover} src={trip.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" onError={(e) => (e.currentTarget.style.display = "none")} />}
        {status !== "passato" && (
          <span className={`absolute top-3 rounded-full bg-black/70 px-2 py-1 text-xs text-ink ${trip.cover ? "right-3" : "left-3"}`}>{status === "corso" ? "In corso" : "In programma"}</span>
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

        <div className="mt-4 flex items-baseline justify-between gap-3">
          <CountEur value={spesa} cls={`font-display text-2xl tabular-nums ${pct > 100 ? "text-down" : "text-ink"}`} />
          <span className="text-sm text-muted">{gg} {gg === 1 ? "giorno" : "giorni"}</span>
        </div>
        <div className="mt-2">
          <Meter className="h-2" label={trip.budget > 0 ? `${Math.round(pct)}% del budget` : "Nessun budget impostato"} max={trip.budget || 1} segments={trip.budget > 0 ? [{ key: "speso", value: spesa, color: pct > 100 ? "var(--down)" : pct > 80 ? "var(--warn)" : trip.colore }] : []} />
          <p className="mt-1 text-xs text-muted">{trip.budget > 0 ? `${Math.round(pct)}% del budget di ${eur(trip.budget)}` : "Nessun budget impostato"}</p>
        </div>

        <div className="mt-4">
          <p className="text-xs text-muted mb-2">Categorie di spesa</p>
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
          {nascoste.length > 0 && <p className="mt-2 text-xs text-accent-ink">+ {nascoste.length === 1 ? "1 altra categoria" : `${nascoste.length} altre categorie`} ({eur(nascoste.reduce((s, c) => s + c.value, 0))}) nei dettagli</p>}
        </div>
      </div>
      <div className="shrink-0 p-4 pt-3">
        <BtnGhost onClick={onOpen} className="w-full">Vedi i dettagli</BtnGhost>
      </div>
      </div>
    </Card>
  );
};

const TripCard = memo(function TripCard({ trip, spesa, speso, onOpen, onHighlight, active }) {
  const status = tripStatus(trip);
  const gg = dayCount(trip.partenza, trip.ritorno);
  const over = trip.budget > 0 && spesa > trip.budget;
  const badge = { passato: "Completato", corso: "In corso", futuro: "In programma" }[status];
  const accent = CONTINENT_COLORS[countryRegion(trip.paese)] || trip.colore;
  return (
    <div className={`cursor-pointer overflow-hidden rounded-2xl border bg-card shadow-card transition hover:shadow-raised ${active ? "border-accent" : "border-transparent"}`} onMouseEnter={onHighlight} onClick={onOpen}>
      {/* senza foto niente copertina vuota: la scheda resta bassa */}
      {trip.cover && (
        <div className="theme-dark-surface relative h-32 overflow-hidden" style={{ background: `linear-gradient(135deg, ${trip.colore}55, transparent), #1e1e21` }}>
          <img src={trip.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" onError={(e) => (e.currentTarget.style.display = "none")} />
          <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-1 text-xs text-ink">{badge}</span>
        </div>
      )}
      <div className="p-4">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: accent }} />
          <h3 className="truncate text-body font-semibold text-ink">{trip.citta ? `${trip.citta}, ${countryLabel(trip.paese)}` : trip.nome}</h3>
        </div>
        <p className="mt-1 truncate text-xs text-muted">{fmtDate(trip.partenza)}, {gg} {gg === 1 ? "giorno" : "giorni"}{trip.persone > 1 ? `, ${trip.persone} persone` : ""}{!trip.cover && `, ${badge.toLowerCase()}`}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {trip.budget > 0 && <Meter className="h-2" label={`${Math.round((spesa / trip.budget) * 100)}% del budget`} max={trip.budget} segments={[{ key: "speso", value: spesa, color: over ? "var(--down)" : accent }]} />}
          </div>
          <span className={`shrink-0 text-body font-semibold tabular-nums ${over ? "text-down" : "text-ink"}`}>{speso}</span>
        </div>
      </div>
    </div>
  );
});
