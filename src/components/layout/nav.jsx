import { BriefcaseBusiness, CalendarClock, ChartColumnBig, ChartNoAxesCombined, HandCoins, Heart, LayoutDashboard, Plane, Tags, Target, Trophy, UserRound, WalletCards } from "lucide-react";

/** Le sezioni dell'app, nell'ordine predefinito. Le impostazioni si aprono dall'ingranaggio accanto all'account. */
export const NAV = [
  { id: "dashboard", label: "Riepilogo", icon: <LayoutDashboard className="w-4 h-4"/> },
  { id: "movimenti", label: "Movimenti", icon: <HandCoins className="w-4 h-4"/> },
  { id: "ricorrenti", label: "Ricorrenti", icon: <CalendarClock className="w-4 h-4"/> },
  { id: "crediti", label: "Crediti", icon: <HandCoins className="w-4 h-4" style={{ transform: "scaleX(-1)" }} /> },
  { id: "rubrica", label: "Rubrica", icon: <UserRound className="w-4 h-4"/> },
  { id: "budget", label: "Budget", icon: <Target className="w-4 h-4"/> },
  { id: "categorie", label: "Categorie", icon: <Tags className="w-4 h-4"/> },
  { id: "conti", label: "Conti", icon: <WalletCards className="w-4 h-4"/> },
  { id: "viaggi", label: "Viaggi", icon: <Plane className="w-4 h-4"/> },
  { id: "investimenti", label: "Investimenti", icon: <ChartNoAxesCombined className="w-4 h-4"/> },
  { id: "carriera", label: "Lavoro", icon: <BriefcaseBusiness className="w-4 h-4"/> },
  { id: "report", label: "Report", icon: <ChartColumnBig className="w-4 h-4"/> },
  { id: "obiettivi", label: "Obiettivi", icon: <Trophy className="w-4 h-4"/> },
  { id: "wishlist", label: "Wishlist", icon: <Heart className="w-4 h-4"/> },
];
