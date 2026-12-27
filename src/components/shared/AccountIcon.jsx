import { Banknote, CreditCard, Landmark, Smartphone, Utensils, Wallet } from "lucide-react";

const ICONS = {
  "Conto corrente": Landmark,
  "Conto virtuale": Smartphone,
  Contanti: Banknote,
  "Carta di credito": CreditCard,
  "Buoni pasto": Utensils,
};

/** Icona del conto: la forma dipende dal tipo, il colore è quello del conto. */
export const AccountIcon = ({ type, color, className = "h-4 w-4" }) => {
  const Icon = ICONS[type] || Wallet;
  // --tint scurisce il colore nel tema chiaro, dove i pastello non si vedrebbero
  return <Icon className={`shrink-0 ${className}`} style={color ? { color: `color-mix(in srgb, ${color} var(--tint), var(--ink))` } : undefined} aria-hidden="true" />;
};
