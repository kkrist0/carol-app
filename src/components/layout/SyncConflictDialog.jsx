import { useState } from "react";
import { eur, fmtDate, labelMk } from "../../utils/helpers";
import Modal from "../ui/Modal";
import { BtnGhost, BtnPrimary } from "../ui/Buttons";
import { equalAppStates } from "../../services/stateSync";

const LABELS = {
  transactions: "Movimento",
  accounts: "Conto",
  categories: "Categoria",
  budgets: "Budget",
  goals: "Obiettivo",
  recurringPayments: "Pagamento ricorrente",
  credits: "Credito",
  trips: "Viaggio",
  wishlist: "Voce della Wishlist",
  jobs: "Contratto",
  payslips: "Busta paga",
  tfrEntries: "Voce TFR",
  assets: "Strumento",
  trades: "Operazione",
  portfolioSnapshots: "Andamento del portafoglio",
  quotes: "Quotazione",
  contacts: "Contatto",
  settings: "Impostazione",
};

const AMOUNTS = ["importo", "netto", "lordo", "prezzo", "target", "saldoIniziale", "valore", "ral", "budget", "costo", "versato", "tfrFondo", "tfrAnno", "valoreBuono", "buonoPasto", "benefitAnnuo"];

const CAMPI = {
  categoria: "categoria", sottocategoria: "sottocategoria", sottocategorie: "sottocategorie", conto: "conto", contoDest: "conto di arrivo",
  metodo: "metodo", note: "descrizione", deletedAt: "eliminato il", tripId: "viaggio", contaDal: "conta dal", compagnia: "logo",
  saldoIniziale: "saldo iniziale", iban: "IBAN", salvato: "messo da parte", target: "traguardo", riscosso: "ricevuto", movimentoId: "spesa collegata",
  contattoId: "contatto", contoRimborso: "conto del rimborso", prossimaData: "prossima scadenza", rateRimanenti: "rate rimanenti",
  citta: "città", quantita: "quantità", ral: "RAL", colore: "colore",
  fattoIl: "archiviato il", txId: "spesa registrata", priorita: "priorità",
  archiviato: "archiviato", creditoId: "credito",
  jobId: "contratto", tfrFondo: "TFR al 31/12", tfrAnno: "quota TFR dell'anno", fondoDal: "fondo pensione dal", fondoMio: "contributo mio al fondo",
  fondoAzienda: "contributo dell'azienda al fondo", finoA: "versamenti fino a", versato: "totale versato",
  mensilitaLorde: "13ª e 14ª lorde", buoniPasto: "buoni pasto", valoreBuono: "valore del buono pasto", buonoPasto: "valore del buono pasto",
  benefitNome: "nome del benefit", benefitAnnuo: "benefit annuo", benefitAnni: "benefit usato",
};

const IMPOSTAZIONI = { theme: "tema", currency: "valuta", travelMode: "modalità viaggio", patrimonioToggles: "voci del patrimonio", navOrder: "ordine del menu", casa: "casa" };

/** Nomi leggibili degli id citati dai record. */
function namesOf(data) {
  const lists = [data?.categories, data?.accounts, data?.trips, data?.assets, data?.contacts, data?.jobs];
  return new Map(lists.flatMap((list) => list || []).map((r) => [r.id, r.nome || r.azienda]));
}

function show(value, names, field) {
  if (value == null || value === "") return "vuoto";
  if (Array.isArray(value)) return value.map((v) => show(v, names)).join(", ");
  if (typeof value === "object") return "modificato";
  if (typeof value === "boolean") return value ? "sì" : "no";
  if (AMOUNTS.includes(field)) return eur(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDate(value.slice(0, 10));
  return names.get(value) || String(value);
}

function describe(value, names, collection) {
  if (value === undefined) return "eliminato";
  if (collection === "budgets") return eur(value);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return show(value, names);
  const day = value.data || value.partenza;
  const amount = AMOUNTS.find((field) => typeof value[field] === "number");
  return [
    day && fmtDate(day),
    value.mese && labelMk(value.mese),
    [value.nome, value.cognome].filter(Boolean).join(" ") || value.persona || value.azienda || value.note || value.descrizione,
    value.quantita && `${value.quantita} quote`,
    amount && eur(value[amount]),
  ].filter(Boolean).join(" · ") || "senza descrizione";
}

/** I campi per cui le due copie non coincidono: la descrizione da sola può essere uguale. */
function differences(mine, other, names) {
  if (typeof mine !== "object" || typeof other !== "object" || !mine || !other) return "";
  return Object.keys(mine)
    .filter((key) => key !== "id" && !equalAppStates({ [key]: mine[key] }, { [key]: other[key] }))
    .map((key) => `${CAMPI[key] || key}: ${show(mine[key], names, key)}`)
    .join(" · ");
}

function title(conflict, names) {
  const label = LABELS[conflict.collection] || conflict.collection;
  if (conflict.collection === "settings") return `${label}: ${IMPOSTAZIONI[conflict.id] || conflict.id}`;
  const [id, sub] = String(conflict.id).split("::");
  const record = conflict.local ?? conflict.remote;
  const name = names.get(id) || record?.nome || record?.persona || record?.azienda;
  return name ? `${label}: ${[name, sub].filter(Boolean).join(" › ")}` : label;
}

export function SyncConflictDialog({ conflicts, data, onResolve }) {
  const [choices, setChoices] = useState({});
  const names = namesOf(data);
  const allResolved = conflicts.every((conflict) => (
    choices[`${conflict.collection}:${conflict.id}`]
  ));

  return (
    <Modal open title="Modifiche da confrontare">
      <p className="mb-4 text-sm text-ink">
        Due dispositivi hanno modificato gli stessi dati mentre erano offline.
        Scegli quale copia mantenere per ogni elemento; le altre modifiche non coinvolte restano unite.
      </p>
      <div className="max-h-[55vh] space-y-4 overflow-y-auto">
        {conflicts.map((conflict) => {
          const key = `${conflict.collection}:${conflict.id}`;
          const choice = choices[key];
          return (
            <section key={key} className="rounded-xl border border-line bg-raised p-3">
              <h2 className="text-sm font-semibold text-ink">{title(conflict, names)}</h2>
              <dl className="mt-1 space-y-1 text-xs text-muted">
                {[["Questo dispositivo", conflict.local, conflict.remote], ["Cloud", conflict.remote, conflict.local]].map(([side, mine, other]) => (
                  <div key={side}>
                    <dt className="inline font-semibold text-ink">{side}: </dt>
                    <dd className="inline">
                      {describe(mine, names, conflict.collection)}
                      {differences(mine, other, names) && <span className="block">{differences(mine, other, names)}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex gap-2">
                <BtnGhost
                  type="button"
                  aria-pressed={choice === "local"}
                  className={choice === "local" ? "!border-accent !bg-accent-soft !text-accent-ink" : ""}
                  onClick={() => setChoices((current) => ({ ...current, [key]: "local" }))}
                >
                  Tieni questo dispositivo
                </BtnGhost>
                <BtnGhost
                  type="button"
                  aria-pressed={choice === "remote"}
                  className={choice === "remote" ? "!border-accent !bg-accent-soft !text-accent-ink" : ""}
                  onClick={() => setChoices((current) => ({ ...current, [key]: "remote" }))}
                >
                  Tieni il cloud
                </BtnGhost>
              </div>
            </section>
          );
        })}
      </div>
      <div className="modal-actions mt-6 flex justify-end">
        <BtnPrimary type="button" disabled={!allResolved} onClick={() => onResolve(choices)}>
          Applica le scelte
        </BtnPrimary>
      </div>
    </Modal>
  );
}
