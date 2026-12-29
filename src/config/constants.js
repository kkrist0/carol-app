
export const STORAGE_KEY = "C.A.R.O.L.:data";
export const BACKUP_PREFIX = "C.A.R.O.L.:backup:";
export const DATA_VERSION = 1;
export const YEAR_MIN = 2024;
export const YEAR_MAX = Math.max(2028, new Date().getFullYear() + 1);
export const ACCOUNT_TYPES = [
  "Conto corrente",
  "Conto virtuale",
  "Contanti",
  "Carta di credito",
  "Buoni pasto",
  "Altro",
];
export const ACCOUNT_ICON_BY_TYPE = {
  "Conto corrente": "🏦",
  "Conto virtuale": "📲",
  Contanti: "💵",
  "Carta di credito": "💳",
  "Buoni pasto": "🍱",
  Altro: "💼",
};
// nota dei valori di fine mese salvati dall'app: distingue quelli scritti a mano
export const SNAPSHOT_AUTO = "Autosalvataggio chiusura mercati";
export const DEFAULT_ACCOUNTS = [];
export const DEFAULT_CATEGORIES = [];

export const CATEGORY_GROUPS = ["Needs", "Wants", "Investimenti", "Entrate"];
export const STARTER_CATEGORIES = [
  ["Stipendio", "Entrate", "💼", "#86EFAC"], ["Altre entrate", "Entrate", "🎁", "#5EEAD4"],
  ["Casa", "Needs", "🏠", "#8B9DF9"], ["Spesa", "Needs", "🛒", "#93C5FD"], ["Trasporti", "Needs", "🚆", "#67E8F9"], ["Salute", "Needs", "💊", "#FCA5A5"],
  ["Ristoranti", "Wants", "🍜", "#FDBA74"], ["Svago", "Wants", "🎬", "#F9A8D4"], ["Shopping", "Wants", "🛍️", "#C4B5FD"], ["Viaggi", "Wants", "✈️", "#FDE68A"],
  ["Investimenti", "Investimenti", "📈", "#2DD4BF"],
].map(([nome, gruppo, icona, colore]) => ({ nome, gruppo, icona, colore }));

export function freshData() {
  return {
    version: DATA_VERSION,
    createdAt: new Date().toISOString(),
    transactions: [],
    accounts: DEFAULT_ACCOUNTS,
    categories: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, ordine: i, sottocategorie: [] })),
    budgets: {},
    goals: [],
    recurringPayments: [],
    credits: [],
    contacts: [],
    trips: [],
    wishlist: [],
    jobs: [],
    salaryEvents: [],
    payslips: [],
    tfrEntries: [],
    assets: [],
    trades: [],
    quotes: {},
    portfolioSnapshots: [],
    trash: [],
    settings: { theme: "dark", onboarded: false, patrimonioToggles: { liquidi: true, investimenti: false, tfr: false } },
    saveCount: 0,
  };
};
export const CEDOLINO_PREFIX = "C.A.R.O.L.:cedolino:";

export const SYNC_CFG_KEY = "C.A.R.O.L.:sync";
// ciò che si sta guardando resta sul dispositivo: non è un dato da sincronizzare
export const VIEW_MONTH_KEY = "C.A.R.O.L.:view:mese";
export const VIEW_PERIOD_KEY = "C.A.R.O.L.:view:report";
export const DEFAULT_SYNC_CFG = { lastSync: null };

export const TFR_DIVISORE = 13.5;      // quota annua di TFR = retribuzione / 13,5
export const TFR_CONTRIBUTO = 0.005;   // 0,5% trattenuto per il fondo di garanzia INPS
export const TFR_RIVAL_BASE = 0.015;   // rivalutazione annua: 1,5% fisso + 75% dell'inflazione

export const MESI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];



export const HOME_BASE = [45.32, 8.86]; // Vigevano



export const metodiSpesa = ["Carta di Debito", "Bonifico", "Contanti", "SDD", "Carta di Credito", "Wallet Digitale", "Carta Prepagata", "Altro"];
export const metodiEntrata = ["Bonifico", "Accredito", "Contanti", "Altro"];

export const COLOR_SET = ["#8B9DF9", "#A5B4FC", "#C4B5FD", "#F0ABFC", "#F9A8D4", "#FDA4AF", "#FCA5A5", "#FDBA74", "#FDE68A", "#86EFAC", "#5EEAD4", "#67E8F9", "#7DD3FC", "#93C5FD", "#94A3B8", "#E2E8F0"];
export const PALETTE = ["#8B9DF9", "#A78BFA", "#F472B6", "#FB7185", "#38BDF8", "#4ADE80", "#FBBF24", "#F87171", "#94A3B8", "#2DD4BF"];



export const SUPPORTED_CURRENCIES = [
  { code: "EUR", symbol: "€", name: "Euro", locale: "it-IT" },
  { code: "USD", symbol: "$", name: "Dollaro Statunitense", locale: "en-US" },
  { code: "CHF", symbol: "CHF", name: "Franco Svizzero", locale: "de-CH" },
  { code: "GBP", symbol: "£", name: "Sterlina Britannica", locale: "en-GB" },
];

export const DEFAULT_EXCHANGE_RATES = {
  EUR: 1,
  USD: 1.08,
  CHF: 0.96,
  GBP: 0.85,
};