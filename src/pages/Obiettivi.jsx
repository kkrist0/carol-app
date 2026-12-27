import { useState } from "react";
import { Card } from "../components/ui/Card";
import { BtnGhost, BtnPrimary } from "../components/ui/Buttons";
import { eur, uid } from "../utils/helpers";
import { Input } from "../components/ui/Forms";
import { EmptyState } from "../components/ui/Typography";
import { PageHeader } from "../components/ui/PageHeader";
import { Meter } from "../components/ui/Meter";

export function Obiettivi({ data, update, notify, setConfirmDlg }) {
  const [nome, setNome] = useState("");
  const [target, setTarget] = useState("");
  const addTo = (id, amt) => update((d) => { const g = d.goals.find((x) => x.id === id); if (g) g.salvato = Math.max(0, g.salvato + amt); return d; });
  return (
    <div className="mx-auto w-full max-w-[2400px]">
      <PageHeader title="Obiettivi" />
      <Card className="mb-5 p-4">
        <h2 className="mb-3 font-display text-lg text-ink">Nuovo obiettivo</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Nome (es. Viaggio in Giappone)" value={nome} onChange={(e) => setNome(e.target.value)} />
          <Input type="number" min="0.01" step="0.01" placeholder="Traguardo €" value={target} onChange={(e) => setTarget(e.target.value)} />
          <BtnPrimary onClick={() => { if (!nome || !(Number(target) > 0)) { notify("Servono un nome e un traguardo maggiore di zero"); return; } update((d) => { d.goals.push({ id: uid(), nome, target: Number(target), salvato: 0, colore: "#5EEAD4" }); return d; }); setNome(""); setTarget(""); notify("Obiettivo creato"); }}>Crea</BtnPrimary>
        </div>
      </Card>
      <div className="space-y-4">
        {data.goals.map((g) => {
          const pct = Math.min(100, (g.salvato / g.target) * 100);
          return (
            <Card key={g.id} className="p-4">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="min-w-0 text-[15px] font-semibold text-ink">{g.nome}</h2>
                <span className="text-sm tabular-nums text-muted">{eur(g.salvato)} di {eur(g.target)} ({Math.round(pct)}%)</span>
              </div>
              <Meter className="h-2.5" label={`${g.nome}: ${Math.round(pct)}%`} max={g.target} segments={[{ key: "salvato", value: g.salvato, color: g.colore }]} />
              <div className="mt-3 flex flex-wrap gap-2">
                {[50, 100, 250].map((a) => <BtnGhost key={a} onClick={() => { addTo(g.id, a); notify(`+${eur(a)} verso ${g.nome}`); }}>+{a}€</BtnGhost>)}
                <button type="button" onClick={() => setConfirmDlg({ msg: `Eliminare l'obiettivo "${g.nome}"?`, onOk: () => update((d) => { d.goals = d.goals.filter((x) => x.id !== g.id); return d; }) })} className="ml-auto min-h-11 px-2 text-sm text-muted hover:text-down">Elimina</button>
              </div>
            </Card>
          );
        })}
        {!data.goals.length && <EmptyState text="Nessun obiettivo. Creane uno qui sopra." />}
      </div>
    </div>
  );
}