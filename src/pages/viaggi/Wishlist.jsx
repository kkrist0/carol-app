import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { countryFlag, countryLabel } from "../../services/geo";
import { eur, uid } from "../../utils/helpers";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Card } from "../../components/ui/Card";
import { Chip, EmptyState } from "../../components/ui/Typography";
import Modal from "../../components/ui/Modal";
import { Input, Label, Select } from "../../components/ui/Forms";
import { usePlaceSearch } from "./luoghi";

export function Wishlist({ data, update, notify, wishEdit, setWishEdit, onConvert }) {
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

  // un desiderio si riaggiunge in un tocco: si toglie subito e si lascia il tempo di annullare
  const remove = (w) => {
    const posto = list.findIndex((x) => x.id === w.id);
    update((d) => { d.wishlist = d.wishlist.filter((x) => x.id !== w.id); return d; });
    notify(`"${w.nome}" tolto dai desideri`, { undo: () => update((d) => { d.wishlist.splice(posto, 0, w); return d; }) });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted">{list.length} {list.length === 1 ? "luogo" : "luoghi"} da visitare</p>
        <BtnPrimary onClick={() => setWishEdit({})}><Plus className="h-4 w-4" aria-hidden="true" />Aggiungi desiderio</BtnPrimary>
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
              <div className="flex gap-2 mt-4 flex-wrap">
                <BtnPrimary onClick={() => onConvert(w)}>Trasforma in viaggio</BtnPrimary>
                <button onClick={() => { setWishEdit(w); }} className="min-h-11 px-1 text-sm text-muted hover:text-ink">Modifica</button>
                <button onClick={() => remove(w)} className="min-h-11 px-1 text-sm text-muted hover:text-down">Elimina</button>
                {w.link && <a href={w.link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center px-1 text-sm text-accent-ink">Apri il link</a>}
              </div>
            </div>
          </Card>
        ))}
        {!list.length && <Card className="p-6 sm:col-span-2 lg:col-span-3"><EmptyState text="Nessun desiderio. Aggiungi i posti che sogni di visitare." /></Card>}
      </div>

      <Modal open={!!wishEdit} onClose={() => { setWishEdit(null); setF(null); }} title={f?.id ? "Modifica luogo" : "Nuovo luogo da visitare"}>
        {f && (
          <div className="space-y-4">
            <div><Label>Nome</Label><Input required data-modal-invalid={String(!f.nome.trim())} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="es. C.A.R.O.L. boreale in Lapponia" /></div>
            <div className="relative">
              <Label>Destinazione</Label>
              <Input required data-modal-invalid={String(!f.paese)} data-modal-message="Seleziona una destinazione dall'elenco dei risultati." value={cityQ} onChange={(e) => setCityQ(e.target.value)} placeholder="Cerca una città…" />
              {matches.length > 0 && cityQ !== f.citta && (
                <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-edge bg-raised shadow-raised">
                  {matches.map((p, i) => (
                    <button key={p.nome + i} onClick={() => { setF({ ...f, citta: p.nome, paese: p.paese, lat: p.lat, lon: p.lon }); setCityQ(p.nome); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-field-muted transition-colors">
                      <span>{countryFlag(p.paese)}</span><span className="text-ink truncate">{p.nome}</span><span className="text-xs text-muted truncate">{countryLabel(p.paese)}</span>
                    </button>
                  ))}
                </div>
              )}
              {f.paese && <p className="text-xs text-muted mt-1">{countryFlag(f.paese)} {countryLabel(f.paese)}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Priorità</Label><Select value={f.priorita} onChange={(e) => setF({ ...f, priorita: e.target.value })}><option value="alta">Alta</option><option value="media">Media</option><option value="bassa">Bassa</option></Select></div>
              <div><Label>Costo stimato €</Label><Input type="number" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} placeholder="es. 1500" /></div>
            </div>
            <div><Label>Foto (link)</Label><Input value={f.foto} onChange={(e) => setF({ ...f, foto: e.target.value })} placeholder="https://…" /></div>
            <div><Label>Link utile</Label><Input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://…" /></div>
            <div><Label>Note</Label><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Periodo migliore, cosa vedere…" /></div>
          </div>
        )}
        <div className="modal-actions flex justify-end gap-3 mt-6">
          <BtnGhost onClick={() => { setWishEdit(null); setF(null); }}>Annulla</BtnGhost>
          <BtnPrimary onClick={save}>Salva desiderio</BtnPrimary>
        </div>
      </Modal>
    </div>
  );
};
