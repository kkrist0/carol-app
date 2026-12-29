import { useState } from "react";
import { Check } from "lucide-react";
import { ACCOUNT_TYPES, COLOR_SET, STARTER_CATEGORIES } from "../../config/constants";
import { parseNumber, uid } from "../../utils/helpers";
import { cents } from "../../utils/finance";
import { BtnGhost, BtnPrimary } from "../ui/Buttons";
import { Input, Label, Select } from "../ui/Forms";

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
  const creaCategorie = () => update((d) => {
    if (!d.categories.length) d.categories = STARTER_CATEGORIES.map((c, i) => ({ ...c, id: uid(), ordine: i, sottocategorie: [] }));
    return d;
  });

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
      <Passo numero={2} fatto={categorie} titolo="Le categorie di spesa">
        <p className="mb-2 text-sm text-muted">Parti da {STARTER_CATEGORIES.length} categorie comuni: puoi rinominarle o toglierle quando vuoi.</p>
        <BtnGhost type="button" onClick={creaCategorie}>Aggiungi le categorie di base</BtnGhost>
      </Passo>
    </ol>
  );
}
