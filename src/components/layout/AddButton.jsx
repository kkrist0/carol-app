import { Plane, Plus } from "lucide-react";

/** Nuovo movimento, o spesa di viaggio se c'è un viaggio in corso. */
export function AddButton({ trip, onAdd, onTripExpense }) {
  const label = trip ? `Aggiungi spesa a ${trip.nome}` : "Nuovo movimento";
  const Icon = trip ? Plane : Plus;
  return (
    <button
      type="button"
      onClick={trip ? onTripExpense : onAdd}
      title={trip ? label : `${label} (N)`}
      aria-label={label}
      aria-keyshortcuts={trip ? undefined : "n"}
      className="grid h-[56px] w-[56px] shrink-0 place-items-center rounded-full bg-accent text-on-accent shadow-raised transition active:scale-95 hover:brightness-110"
    >
      <Icon className="h-[24px] w-[24px] stroke-[2.4]" aria-hidden="true" />
    </button>
  );
}
