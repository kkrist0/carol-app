import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Plus, Share2 } from "lucide-react";
import { countryFlag, countryLabel } from "../services/geo";
import { eur, fmtDate, todayISO } from "../utils/helpers";
import { TIPI, dividiWishlist, perTipo, testoAcquisti } from "../utils/wishlist";
import { BtnGhost, BtnModifica, BtnPrimary } from "../components/ui/Buttons";
import { ChoiceStepper } from "../components/ui/ChoiceStepper";
import { Card } from "../components/ui/Card";
import { Dettagli } from "../components/ui/Dettagli";
import { ListRow } from "../components/ui/ListRow";
import { PageHeader } from "../components/ui/PageHeader";
import { Chip, EmptyState } from "../components/ui/Typography";
import { TripModal } from "./viaggi/TripModal";
import { WishModal } from "./wishlist/WishModal";

const FILTRI = [{ value: "tutto", label: "Tutto" }, ...Object.entries(TIPI).map(([value, t]) => ({ value, label: t.nome }))];

const sottotitolo = (w) => {
  if (w.tipo === "luogo") return `${countryFlag(w.paese)} ${[w.citta, countryLabel(w.paese)].filter(Boolean).join(", ")}`;
  if (w.tipo === "video") return [w.formato === "serie" ? "Serie TV" : "Film", w.anno].filter(Boolean).join(", ");
  if (w.tipo === "libro" && (w.autore || w.anno)) return [w.autore, w.anno].filter(Boolean).join(", ");
  return TIPI[w.tipo].uno;
};

export function WishlistPage({ data, update, notify, setTxModal, setPage, voceDaAprire, onVoceAperta }) {
  const [filtro, setFiltro] = useState("tutto");
  const [edit, setEdit] = useState(() => data.wishlist.find((w) => w.id === voceDaAprire) || null); // null | voce, senza id se nuova
  useEffect(() => { onVoceAperta(); }, [onVoceAperta]);
  const [prenota, setPrenota] = useState(null); // null | { id, trip }
  const { aperti, fatti, sospesi, prenotati, totale } = useMemo(
    () => dividiWishlist(data.wishlist.filter((w) => filtro === "tutto" || w.tipo === filtro), data.trips),
    [data.wishlist, data.trips, filtro],
  );

  const imposta = (id, campi) => update((d) => { const w = d.wishlist.find((x) => x.id === id); if (w) Object.assign(w, campi); return d; });
  // si torna com'era: anche il legame con il viaggio
  const cambia = (w, campi, messaggio) => {
    imposta(w.id, campi);
    notify(messaggio, { undo: () => imposta(w.id, { fattoIl: w.fattoIl ?? null, tripId: w.tripId ?? null, txId: w.txId ?? null }) });
  };

  const salva = (w) => {
    update((d) => {
      const i = d.wishlist.findIndex((x) => x.id === w.id);
      if (i >= 0) d.wishlist[i] = w; else d.wishlist.push(w);
      return d;
    });
    setEdit(null);
    notify(edit.id ? "Voce aggiornata" : "Aggiunta alla Wishlist");
  };

  // si riaggiunge in un tocco: si toglie subito e si lascia il tempo di annullare
  const elimina = (id) => {
    const posto = data.wishlist.findIndex((x) => x.id === id);
    const w = data.wishlist[posto];
    update((d) => { d.wishlist = d.wishlist.filter((x) => x.id !== id); return d; });
    setEdit(null);
    notify(`"${w.nome}" tolto dalla Wishlist`, { undo: () => update((d) => { d.wishlist.splice(posto, 0, w); return d; }) });
  };

  const salvaViaggio = (trip) => {
    update((d) => {
      d.trips.push(trip);
      const w = d.wishlist.find((x) => x.id === prenota.id);
      if (w) w.tripId = trip.id;
      return d;
    });
    setPrenota(null);
    notify(`"${trip.nome}" aggiunto ai viaggi`, { action: { label: "Apri Viaggi", run: () => setPage("viaggi") } });
  };

  const nuova = () => setEdit({ tipo: filtro === "tutto" ? "acquisto" : filtro });
  const azioni = {
    onEdit: setEdit,
    onArchivia: (w) => cambia(w, { fattoIl: todayISO() }, `"${w.nome}" archiviato`),
    onSpesa: (w) => setTxModal({ tipo: "spesa", importo: w.costo, note: w.nome, wishId: w.id }),
    onPrenota: (w) => setPrenota({ id: w.id, trip: { nome: w.nome, paese: w.paese, citta: w.citta, lat: w.lat, lon: w.lon, budget: w.costo || "" } }),
    onViaggi: () => setPage("viaggi"),
  };
  const daCondividere = filtro === "tutto" || filtro === "acquisto" ? testoAcquisti(data.wishlist) : "";
  // sul telefono si sceglie l'app, sul computer si copia e si incolla dove serve
  const condividi = async () => {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ text: daCondividere });
      await navigator.clipboard.writeText(daCondividere);
      notify("Lista degli acquisti copiata: incollala dove vuoi");
    } catch (e) {
      if (e.name !== "AbortError") notify("Condivisione non riuscita", { error: true });
    }
  };
  const riepilogo = [
    `${sospesi} in sospeso`,
    prenotati && `${prenotati} ${prenotati === 1 ? "prenotato" : "prenotati"}`,
    totale > 0 && `stima ${eur(totale)}`,
  ].filter(Boolean).join(", ");

  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader
        title="Wishlist"
        secondary={<ChoiceStepper label="Tipo" value={filtro} onChange={setFiltro} options={FILTRI} />}
        primary={<BtnPrimary onClick={nuova}><Plus className="h-4 w-4" aria-hidden="true" />Nuova voce</BtnPrimary>}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted tabular-nums">{riepilogo}</p>
        {daCondividere && <BtnGhost onClick={condividi}><Share2 className="h-4 w-4" aria-hidden="true" />Condividi acquisti</BtnGhost>}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {aperti.map((v) => <Voce key={v.w.id} {...v} {...azioni} />)}
        {!aperti.length && (
          <Card className="p-4 text-center md:col-span-full">
            <EmptyState text={fatti.length ? "Niente in sospeso." : "Ancora niente. Segna qui quello che vuoi comprare, visitare, guardare o leggere."} />
            <BtnGhost onClick={nuova} className="mb-2">Aggiungi una voce</BtnGhost>
          </Card>
        )}
      </div>

      {fatti.length > 0 && (
        <Dettagli label={`Archiviati (${fatti.length})`} className="mt-4">
          <Card className="divide-y divide-line px-4">
            {fatti.map(({ w, il }) => (
              <ListRow key={w.id} onClick={() => setEdit(w)} title={w.nome} meta={<span>{sottotitolo(w)}</span>}
                trailing={<span className="shrink-0 text-sm text-muted">{fmtDate(il)}</span>} />
            ))}
          </Card>
        </Dettagli>
      )}

      {edit && (
        <WishModal
          key={edit.id || "nuova"}
          wish={edit}
          archiviata={fatti.some((v) => v.w.id === edit.id)}
          onClose={() => setEdit(null)}
          onSave={salva}
          onDelete={() => elimina(edit.id)}
          onRiapri={() => { setEdit(null); cambia(edit, { fattoIl: null, tripId: null, txId: null }, `"${edit.nome}" di nuovo in sospeso`); }}
        />
      )}
      <TripModal open={!!prenota} trip={prenota?.trip} onClose={() => setPrenota(null)} onSave={salvaViaggio} casa={data.settings?.casa} />
    </div>
  );
}

const PRIORITA = { alta: "Priorità alta", bassa: "Priorità bassa" };

function Voce({ w, stato, trip, onEdit, onArchivia, onSpesa, onPrenota, onViaggi }) {
  const verticale = w.tipo === "video" || w.tipo === "libro";
  const { link, foto } = perTipo(w); // le voci vecchie possono avere campi che il tipo non prevede più
  return (
    <Card className="flex gap-4 p-4 sm:p-6">
      {foto && (
        <img src={foto} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")}
          className={`w-16 shrink-0 self-start rounded-lg object-cover ${verticale ? "aspect-[2/3]" : "aspect-square"}`} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h2 className="line-clamp-2 min-w-0 break-words text-body font-semibold text-ink">{w.nome}</h2>
          <BtnModifica nome={w.nome} onClick={() => onEdit(w)} className="-my-2.5 -mr-3" />
        </div>
        <div className="mt-1 flex min-h-6 items-center gap-2">
          <p className="min-w-0 truncate text-sm text-muted">{sottotitolo(w)}</p>
          {trip ? <Chip tone="up">{stato === "corso" ? "In viaggio" : "Prenotato"}</Chip> : PRIORITA[w.priorita] && <Chip>{PRIORITA[w.priorita]}</Chip>}
        </div>
        {trip && <p className="text-sm text-muted">Dal {fmtDate(trip.partenza)} al {fmtDate(trip.ritorno)}</p>}
        {!trip && w.costo > 0 && <p className="text-sm text-muted tabular-nums">Stima: {eur(w.costo)}</p>}
        {w.note && <p className="mt-1 line-clamp-2 text-sm text-muted">{w.note}</p>}
        {link && <a href={link} target="_blank" rel="noreferrer" aria-label={`Apri il link di ${w.nome}`} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-accent-ink hover:underline">Apri il link<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          {trip ? <BtnGhost onClick={onViaggi}>Apri Viaggi</BtnGhost> : <>
            {w.tipo === "acquisto" && <BtnGhost onClick={() => onSpesa(w)}>Registra spesa</BtnGhost>}
            {w.tipo === "luogo" && <BtnGhost onClick={() => onPrenota(w)}>Crea il viaggio</BtnGhost>}
            <BtnGhost onClick={() => onArchivia(w)}>Archivia</BtnGhost>
          </>}
        </div>
      </div>
    </Card>
  );
}
