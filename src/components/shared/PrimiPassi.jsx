import { useState } from "react";
import { Check } from "lucide-react";
import { ACCOUNT_TYPES, COLOR_SET } from "../../config/constants";
import { parseNumber, uid } from "../../utils/helpers";
import { cents } from "../../utils/finance";
import { BtnPrimary } from "../ui/Buttons";
import { Input, Label, Select } from "../ui/Forms";

// il primo movimento è una spesa: gli altri gruppi si aggiungono poi in Categorie
const GRUPPI_SPESA = ["Needs", "Wants"];

const Passo = ({ numero, fatto, titolo, children }) => (
  <li className="flex gap-3">
    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${fatto ? "bg-up/15 text-up" : "bg-field-muted text-ink"}`}>
      {fatto ? <Check className="h-4 w-4" aria-label="Fatto" /> : numero}
    </span>
    <div className="min-w-0 flex-1">
      <h3 className="pt-1 text-body font-semibold text-ink">{titolo}</h3>
      {!fatto && <div className="mt-2">{children}</div>}
    </div>
  </li>
);

/** Senza un conto e una categoria non si registra nulla: si creano qui, senza cambiare pagina. */
export function PrimiPassi({ data, update }) {
  const [f, setF] = useState({ nome: "", tipo: ACCOUNT_TYPES[0], saldo: "" });
  const [c, setC] = useState({ nome: "", gruppo: GRUPPI_SPESA[0] });
  const conto = data.accounts.length > 0;
  const categorie = data.categories.length > 0;

  const creaConto = (e) => {
    e.preventDefault();
    if (!f.nome.trim()) return;
    const saldo = f.saldo.trim() ? parseNumber(f.saldo) : 0;
    if (saldo == null) {
      const campo = e.currentTarget.querySelector('[inputmode="decimal"]');
      campo.setCustomValidity("Scrivi un importo, per esempio 1.500,50");
      campo.reportValidity();
      return;
    }
    update((d) => {
      d.accounts.push({ id: uid(), nome: f.nome.trim(), tipo: f.tipo, saldoIniziale: cents(saldo), colore: COLOR_SET[0] });
      return d;
    });
  };
  const creaCategoria = (e) => {
    e.preventDefault();
    if (!c.nome.trim()) return;
    update((d) => {
      d.categories.push({ id: uid(), nome: c.nome.trim(), gruppo: c.gruppo, colore: COLOR_SET[0], sottocategorie: [], ordine: 0 });
      return d;
    });
  };

  return (
    <ol className="space-y-6">
      <Passo numero={1} fatto={conto} titolo="Il tuo primo conto">
        <form onSubmit={creaConto} className="grid gap-4 sm:grid-cols-3">
          <div><Label>Nome del conto</Label><Input required placeholder="Es. Conto principale" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
          <div><Label>Tipo</Label><Select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{ACCOUNT_TYPES.map((t) => <option key={t}>{t}</option>)}</Select></div>
          <div><Label>Saldo di oggi (€)</Label><Input inputMode="decimal" placeholder="0,00" value={f.saldo} onChange={(e) => { e.target.setCustomValidity(""); setF({ ...f, saldo: e.target.value }); }} /></div>
          <BtnPrimary type="submit" className="sm:col-span-3 sm:justify-self-start">Crea il conto</BtnPrimary>
        </form>
      </Passo>
      <Passo numero={2} fatto={categorie} titolo="La tua prima categoria">
        <form onSubmit={creaCategoria} className="grid gap-4 sm:grid-cols-2">
          <div><Label>Nome della categoria</Label><Input required placeholder="Es. Spesa" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} /></div>
          <div><Label>Gruppo</Label><Select value={c.gruppo} onChange={(e) => setC({ ...c, gruppo: e.target.value })}>{GRUPPI_SPESA.map((g) => <option key={g}>{g}</option>)}</Select></div>
          <BtnPrimary type="submit" className="sm:col-span-2 sm:justify-self-start">Crea la categoria</BtnPrimary>
          <p className="text-sm text-muted sm:col-span-2">Nella pagina Categorie potrai poi crearne altre: per le spese, per gli investimenti e per le entrate.</p>
        </form>
      </Passo>
    </ol>
  );
}
