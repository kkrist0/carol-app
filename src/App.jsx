import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  lazy,
  Suspense,
} from "react";

import {
  eur,
  todayISO,
  convertTripExpenses,
  monthKey,
  addMonthsMk,
  endOfMonthIso,
  getTxGroup,
  uid,
  getCategoryGroups,
  applyTheme,
  setGlobalCurrency,
  ensureTravelCategory,
} from "./utils/helpers";

import {
  DEFAULT_SYNC_CFG,
  ACCOUNT_ICON_BY_TYPE,
  STORAGE_KEY,
  BACKUP_PREFIX,
  SYNC_CFG_KEY,
  DATA_VERSION,
  freshData,
  DEFAULT_EXCHANGE_RATES,
} from "./config/constants";

// --- SERVIZI ---
import { repository, syncableState, uniscePreservando } from "./services/repository";
import { equalAppStates, mergeAppStates, rebaseEdits, resolveAppStateConflicts } from "./services/stateSync";

// --- COMPONENTI UI COMUNI ---
import { Logo } from "./components/Logo";
import { BtnPrimary, BtnGhost } from "./components/Buttons";
import { ErrorBoundary } from "./components/ErrorBoundary";
import Modal from "./components/Modal";
import { CommandPalette } from "./components/CommandPalette";
import { useBottomSheetDrag } from "./hooks/useBottomSheetDrag";

// --- MODALI ---
import { TxModal } from "./components/shared/TxModal";

const PAGE_HISTORY_KEY = "__carolPage";

// --- PAGINE ---
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((module) => ({ default: module.Dashboard }))
);
const Movimenti = lazy(() =>
  import("./pages/Movimenti").then((module) => ({ default: module.Movimenti }))
);
const BudgetPage = lazy(() =>
  import("./pages/Budget").then((module) => ({ default: module.BudgetPage }))
);
const CategoriePage = lazy(() =>
  import("./pages/Categorie").then((module) => ({ default: module.CategoriePage }))
);
const CatModal = lazy(() =>
  import("./pages/Categorie").then((module) => ({ default: module.CatModal }))
);
const Conti = lazy(() =>
  import("./pages/Conti").then((module) => ({ default: module.Conti }))
);
const TripExpenseModal = lazy(() =>
  import("./pages/Viaggi").then((module) => ({ default: module.TripExpenseModal }))
);
const ViaggiPage = lazy(() =>
  import("./pages/Viaggi").then((module) => ({ default: module.ViaggiPage }))
);
const InvestimentiPage = lazy(() =>
  import("./pages/Investimenti").then((module) => ({ default: module.InvestimentiPage }))
);
const CarrieraPage = lazy(() =>
  import("./pages/Carriera").then((module) => ({ default: module.CarrieraPage }))
);
const Report = lazy(() =>
  import("./pages/Report").then((module) => ({ default: module.Report }))
);
const Obiettivi = lazy(() =>
  import("./pages/Obiettivi").then((module) => ({ default: module.Obiettivi }))
);
const Impostazioni = lazy(() =>
  import("./pages/Impostazioni").then((module) => ({ default: module.Impostazioni }))
);
const Ricorrenti = lazy(() =>
  import("./pages/Ricorrenti").then((module) => ({ default: module.Ricorrenti }))
);
const Crediti = lazy(() =>
  import("./pages/Crediti").then((module) => ({ default: module.Crediti }))
);
const Rubrica = lazy(() =>
  import("./pages/Rubrica").then((module) => ({ default: module.Rubrica }))
);
import { storage } from "./services/storage";
import { Spinner } from "./components/Spinner";
import { StyleTag } from "./components/Typography";
import { marketData } from "./services/markets";
import { BriefcaseBusiness, CalendarClock, ChartColumnBig, ChartNoAxesCombined, HandCoins, LayoutDashboard, LogOut, Menu as MenuIcon, Plane, Plus, Search, Settings, Tags, Target, Trophy, UserRound, WalletCards, X } from "lucide-react";
import { supabase, supabaseConfigured } from "./services/supabase";
import { AuthScreen } from "./components/AuthScreen";
import { AccountSetup } from "./components/AccountSetup";
import { GoogleMark } from "./components/GoogleMark";
import { MailServiceError, mailService } from "./services/mail";
import { rememberGoogleMailConsent } from "./services/googleMailAuth";
import { SyncConflictDialog } from "./components/SyncConflictDialog";

function hasGoogleIdentity(user) {
  return user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google") ||
    user?.identities?.some((identity) => identity.provider === "google");
}

function AccountIdentity({ user }) {
  const isGoogleUser =
    user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google");
  const email = user?.email || "Account personale";
  const initial = email.trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold ${
          isGoogleUser
            ? "bg-white"
            : "border border-indigo-300/20 bg-indigo-400/10 text-indigo-200"
        }`}
      >
        {isGoogleUser ? (
          <GoogleMark className="h-5 w-5" />
        ) : (
          initial
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          Account
        </span>
        <span className="block truncate text-xs text-slate-200" title={email}>
          {email}
        </span>
      </span>
    </div>
  );
}

function PersistenceStatus({
  saveState,
  syncState,
  pendingPush,
  lastSync,
  hasRemote,
  onRefresh,
}) {
  const localLabel =
    saveState === "saving"
      ? "Salvataggio…"
      : saveState === "error"
        ? "Errore di salvataggio"
        : "Salvato in locale";
  const localTone =
    saveState === "saving"
      ? "border-amber-400/20 bg-amber-400/5 text-amber-200"
      : saveState === "error"
        ? "border-rose-400/20 bg-rose-400/5 text-rose-200"
        : "border-emerald-400/20 bg-emerald-400/5 text-emerald-200";
  const localDot =
    saveState === "saving"
      ? "animate-pulse bg-amber-400"
      : saveState === "error"
        ? "bg-rose-400"
        : "bg-emerald-400";
  const syncBusy = syncState === "pulling" || syncState === "pushing";
  const cloudLabel =
    syncState === "pulling"
      ? "Lettura dal cloud…"
      : syncState === "pushing"
        ? "Scrittura nel cloud…"
        : syncState === "error"
          ? "Errore di sincronizzazione"
          : pendingPush
            ? "Invio in attesa"
            : syncState === "ok" || lastSync
              ? "Sincronizzato"
              : "Non ancora sincronizzato";
  const cloudTone =
    syncState === "error"
      ? "border-rose-400/20 bg-rose-400/5 text-rose-200"
      : syncBusy || pendingPush
        ? "border-amber-400/20 bg-amber-400/5 text-amber-200"
        : syncState === "ok" || lastSync
          ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-200"
          : "border-white/10 bg-white/5 text-slate-400";
  const cloudDot =
    syncState === "error"
      ? "bg-rose-400"
      : syncBusy || pendingPush
        ? "animate-pulse bg-amber-400"
        : syncState === "ok" || lastSync
          ? "bg-emerald-400"
          : "bg-slate-500";
  const rowClass =
    "flex min-h-9 w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[10px] transition-colors";

  return (
    <div
      role="group"
      aria-label="Stato dei salvataggi"
      className="space-y-1.5"
    >
      <div
        role="status"
        aria-live="polite"
        className={`${rowClass} ${localTone}`}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${localDot}`} />
        <span className="shrink-0 font-semibold uppercase tracking-wide text-slate-400">
          Locale
        </span>
        <span className="min-w-0 flex-1 truncate">{localLabel}</span>
      </div>
      {hasRemote && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={syncBusy}
          title="Rileggi i dati dal cloud"
          aria-label={`Stato cloud: ${cloudLabel}. Attiva per rileggere i dati dal cloud.`}
          className={`${rowClass} ${cloudTone} text-left hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:cursor-wait disabled:opacity-70`}
        >
          {syncBusy ? (
            <Spinner />
          ) : (
            <span className={`h-2 w-2 shrink-0 rounded-full ${cloudDot}`} />
          )}
          <span className="shrink-0 font-semibold uppercase tracking-wide text-slate-400">
            Cloud
          </span>
          <span aria-live="polite" className="min-w-0 flex-1 truncate">
            {cloudLabel}
          </span>
          {!syncBusy && (
            <span className="shrink-0 text-slate-400" aria-hidden="true">
              ↻
            </span>
          )}
        </button>
      )}
    </div>
  );
}

/* ============================================================
   APP PRINCIPALE
   ============================================================ */
export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [authError, setAuthError] = useState("");
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [accountState, setAccountState] = useState({ status: "loading", userId: null, legacyData: null });
  const [signOutError, setSignOutError] = useState("");
  const [mailConnectionError, setMailConnectionError] = useState("");
  const [mailSettingsRevision, setMailSettingsRevision] = useState(0);
  const capturedGoogleRefreshToken = useRef(null);

  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      setAuthError("");
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setAuthError(error.message);
      setSession(data?.session || null);
      setAuthReady(true);
    }).catch((error) => {
      setAuthError(error.message || "Impossibile verificare la sessione.");
      setAuthReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const googleRefreshToken = session?.provider_refresh_token;
  const googleIdentity = hasGoogleIdentity(session?.user);
  useEffect(() => {
    if (!googleRefreshToken || !googleIdentity || !session?.user?.id) return undefined;
    if (capturedGoogleRefreshToken.current === googleRefreshToken) return undefined;

    let active = true;
    capturedGoogleRefreshToken.current = googleRefreshToken;
    mailService.saveGoogleRefreshToken(googleRefreshToken)
      .then(() => {
        rememberGoogleMailConsent();
        if (active) {
          setMailConnectionError("");
          setMailSettingsRevision((revision) => revision + 1);
        }
      })
      .catch((error) => {
        if (active) setMailConnectionError(error.message || "Collegamento Gmail non riuscito.");
      });

    return () => { active = false; };
  }, [googleIdentity, googleRefreshToken, session?.user?.id]);

  useEffect(() => {
    if (!supabaseConfigured) {
      storage.setScope("");
      repository.setAuthenticatedUser(null);
      return;
    }
    const userId = session?.user?.id;
    if (!userId) {
      storage.setScope("");
      repository.setAuthenticatedUser(null);
      return;
    }

    let active = true;
    storage.setScope(userId);
    repository.setAuthenticatedUser(userId);
    Promise.all([repository.pull(), repository.loadLegacyLocal()])
      .then(([remoteData, legacyData]) => {
        if (!active) return;
        if (remoteData) {
          setAccountState({ status: "ready", userId, legacyData: null });
        } else if (legacyData) {
          setAccountState({ status: "import", userId, legacyData });
        } else {
          setAccountState({ status: "ready", userId, legacyData: null });
        }
      })
      .catch(async (error) => {
        // senza rete si apre la copia locale, ma solo con una base: senza, al ritorno vincerebbe il cloud
        const offline = error.retriable !== false
          && await repository.loadSyncBase()
          && await repository.loadLocal().catch(() => null);
        if (active && offline) {
          setAccountState({ status: "ready", userId, legacyData: null });
          return;
        }
        if (active) setAccountState({
          status: "error",
          userId,
          legacyData: null,
          error: error.message,
          issues: error.issues || [],
        });
      });
    return () => { active = false; };
  }, [session?.user?.id]);

  const signOut = async () => {
    setSignOutError("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) setSignOutError(error.message);
    } catch (error) {
      setSignOutError(error.message || "Impossibile uscire dall’account.");
    }
  };

  if (!supabaseConfigured) return <FinanceApp />;
  if (!authReady) {
    return <div className="min-h-screen bg-[#0A0C12] flex items-center justify-center text-sm text-slate-400">Caricamento account…</div>;
  }
  if (authError) {
    return <div role="alert" className="min-h-screen bg-[#0A0C12] p-8 text-rose-300">{authError}</div>;
  }
  if (passwordRecovery) {
    return <AuthScreen initialMode="new-password" onPasswordUpdated={() => setPasswordRecovery(false)} />;
  }
  if (session && (accountState.userId !== session.user.id || ["loading", "checking"].includes(accountState.status))) {
    return <div className="min-h-screen bg-[#0A0C12] flex items-center justify-center text-sm text-slate-400">Caricamento account…</div>;
  }
  if (!session) return <AuthScreen />;
  if (accountState.status === "error") {
    return (
      <div role="alert" className="min-h-screen bg-[#0A0C12] p-8 text-rose-300">
        <p>Impossibile caricare i dati dell’account: {accountState.error}</p>
        {accountState.issues?.length > 0 && (
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
            {accountState.issues.map((issue, index) => (
              <li key={`${issue.collection || "record"}-${issue.code || index}`}>
                {issue.collection || "Dati"}: {issue.code || "riferimento da verificare"}
                {Number.isFinite(Number(issue.count)) ? ` (${Number(issue.count)})` : ""}
              </li>
            ))}
          </ul>
        )}
        {accountState.issues?.length > 0 && (
          <p className="mt-4 text-sm text-slate-400">
            I dati legacy sono stati conservati; correggi le anomalie e riprova la migrazione.
          </p>
        )}
      </div>
    );
  }
  if (accountState.status === "import") {
    return (
      <>
        <AccountSetup
          email={session.user.email}
          legacyData={accountState.legacyData}
          onComplete={() => setAccountState({ status: "ready", userId: session.user.id, legacyData: null })}
          onSignOut={signOut}
        />
        {signOutError && <p role="alert" className="fixed bottom-4 left-4 text-sm text-rose-300">{signOutError}</p>}
      </>
    );
  }
  return <FinanceApp
    user={session.user}
    mailConnectionError={mailConnectionError}
    mailSettingsRevision={mailSettingsRevision}
    onSignOut={signOut}
    signOutError={signOutError}
  />;
}

function FinanceApp({ user = null, mailConnectionError = "", mailSettingsRevision = 0, onSignOut, signOutError }) {
  const [data, setData] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [page, setPageState] = useState(() => (
    new URLSearchParams(window.location.search).get("page") === "impostazioni"
      ? "impostazioni"
      : "dashboard"
  ));
  const pageHistoryRootRef = useRef(null);
  const setPage = useCallback((nextPage) => {
    const resolvedPage = typeof nextPage === "function" ? nextPage(page) : nextPage;
    if (resolvedPage === page) return;

    window.history.pushState(
      { ...window.history.state, [PAGE_HISTORY_KEY]: resolvedPage },
      "",
      window.location.href,
    );
    setPageState(resolvedPage);
  }, [page]);
  const [saveState, setSaveState] = useState("saved");
  const [toast, setToast] = useState(null);
  const [txModal, setTxModal] = useState(null); // null | {} | tx
  const [catEditor, setCatEditor] = useState(null); // null | {cat?, prefillName?, prefillGroup?, onDone?}
  const [confirmDlg, setConfirmDlg] = useState(null); // {msg, onOk}
  const [palette, setPalette] = useState(false);
  const [quickCreate, setQuickCreate] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draggedNavId, setDraggedNavId] = useState(null);
  const [navEntranceComplete, setNavEntranceComplete] = useState(false);
  const [desktopNavDropTarget, setDesktopNavDropTarget] = useState(null);
  const [mobileDropTarget, setMobileDropTarget] = useState(null);
  const mobileNavGridRef = useRef(null);
  const desktopNavDragRef = useRef(null);
  const suppressDesktopNavClickRef = useRef(false);
  const desktopNavClickResetRef = useRef(null);
  const mobileTouchDragRef = useRef(null);
  const mobileNavReorderRef = useRef(null);
  const suppressMobileNavClickRef = useRef(false);
  const mobileNavClickResetRef = useRef(null);
  const menuTriggerRef = useRef(null);
  const menuCloseRef = useRef(null);
  const menuSheetRef = useRef(null);
  const closeMobileMenu = useCallback(() => setMenuOpen(false), []);
  const menuDragHandleProps = useBottomSheetDrag(menuSheetRef, closeMobileMenu);
  const [syncCfg, setSyncCfg] = useState(DEFAULT_SYNC_CFG);
  const [syncState, setSyncState] = useState("idle"); // idle | pulling | pushing | ok | error
  const [syncError, setSyncError] = useState(null);
  const [pendingPush, setPendingPush] = useState(false);
  const [syncConflicts, setSyncConflicts] = useState(null);
  const needsInitialPush = useRef(false);
  const [quickTripExpense, setQuickTripExpense] = useState(null); // null | { trip }

  useEffect(() => {
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";

    if (!pageHistoryRootRef.current) {
      pageHistoryRootRef.current = {
        ...window.history.state,
        [PAGE_HISTORY_KEY]: "dashboard",
      };
      window.history.pushState(
        pageHistoryRootRef.current,
        "",
        window.location.href,
      );
    }

    const handlePopState = (event) => {
      const previousPage = event.state?.[PAGE_HISTORY_KEY];
      if (typeof previousPage === "string") {
        setPageState(previousPage);
      } else {
        window.history.pushState(
          pageHistoryRootRef.current,
          "",
          window.location.href,
        );
        setPageState("dashboard");
      }
      setMenuOpen(false);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);

  const saveTimer = useRef(null);
  const pushTimer = useRef(null);
  const skipSave = useRef(true);
  const skipPush = useRef(true);

  const nowMk = monthKey(new Date());
  const isAuthenticated = Boolean(user?.id);
  const [selMonth, setSelMonth] = useState(nowMk);
  const isCurrentMonth = selMonth === nowMk;

  const [ rates, setRates] = useState(DEFAULT_EXCHANGE_RATES);
  const fetchedRatesRef = useRef(false);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  /* ---------- Normalizzazione / migrazioni ---------- */
  const normalize = useCallback((d) => {
    if (!d.trash) d.trash = [];
    if (!d.settings) d.settings = { theme: "dark", onboarded: false };
    if (!d.groups || !d.groups.length)
      d.groups = [
        ...new Set((d.categories || []).flatMap((c) => getCategoryGroups(c))),
      ];
    (d.categories || []).forEach((c, i) => {
      if (c.ordine == null) c.ordine = i;
      if (!c.sottocategorie) c.sottocategorie = [];
    });
    (d.accounts || []).forEach((a) => {
      if (!a.icona) a.icona = ACCOUNT_ICON_BY_TYPE[a.tipo] || "💼";
    });
    if (!d.budgets) d.budgets = {};
    if (!d.goals) d.goals = [];
    if (!d.recurringPayments) d.recurringPayments = [];
    if (!d.credits) d.credits = [];
    if (!Array.isArray(d.contacts)) d.contacts = [];
    if (!d.trips) d.trips = [];
    delete d.tripExpenses;
    if (!d.wishlist) d.wishlist = [];
    delete d.accountTypes;
    d.trips.forEach((trip) => delete trip.syncFinanza);

    if (!d.jobs) d.jobs = [];
    if (!d.payslips) d.payslips = [];
    d.payslips.forEach((payslip) => {
      if (payslip.cedolino?.tipo === "drive" || payslip.cedolino?.driveFileId) {
        payslip.cedolino = null;
      }
    });
    if (!d.tfrEntries) d.tfrEntries = [];
    delete d.documenti;
    if (!d.salaryEvents) d.salaryEvents = [];
    if (!d.assets) d.assets = [];
    if (!d.trades) d.trades = [];
    if (!d.quotes) d.quotes = {};
    delete d.settings.drive;
    delete d.settings.market;
    return d;
  }, []);
  /* ---------- Gestione Tema Chiaro / Scuro ---------- */
  useEffect(() => {
    if (data?.settings?.theme) {
      applyTheme(data.settings.theme);
    } else {
      applyTheme('dark');
    }
  }, [data?.settings?.theme]);

  /* ---------- Gestione Cambio Valuta ---------- */
  useEffect(() => {
  if (fetchedRatesRef.current) return;
  fetchedRatesRef.current = true;

  marketData.getExchangeRates().then((liveRates) => {
    if (liveRates && Object.keys(liveRates).length > 0) {
      setRates(liveRates);

      setData((prevData) => {
        if (!prevData) return prevData;
        return {
          ...prevData,
          _ratesUpdated: Date.now(),
        };
      });
    }
  });
}, []);

useEffect(() => {
  const selectedCurrency = data?.settings?.currency || "EUR";
  setGlobalCurrency(selectedCurrency, rates);
}, [data?.settings?.currency, rates]);

  // ultimo stato, per le funzioni asincrone che hanno atteso la rete
  const dataRef = useRef(null);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const needsPull = useRef(false);

  /* ---------- Caricamento: locale subito, poi sincronizzazione remota ---------- */
  useEffect(() => {
    (async () => {
      let cfg = DEFAULT_SYNC_CFG;
      try {
        const r = await storage?.get(SYNC_CFG_KEY);
        if (r?.value) {
          const savedCfg = { ...DEFAULT_SYNC_CFG, ...JSON.parse(r.value) };
          cfg = savedCfg.provider === "supabase"
            ? { ...DEFAULT_SYNC_CFG, lastSync: savedCfg.lastSync }
            : savedCfg;
        }
      } catch {
        //ignore the exceptions
      }
      setSyncCfg(cfg);
      repository.setRemote(cfg);

      let d = await repository.loadLocal();
      const hasLocalData = Boolean(d);
      if (!d) {
        d = freshData(!isAuthenticated);
        await repository.saveLocal(d);
      }
      d = normalize(d);
      setData(d);
      if (d.settings?.lastDashboardMonth)
        setSelMonth(d.settings.lastDashboardMonth);
      setTimeout(() => setLoaded(true), 150);

      if (repository.hasRemote) {
        setSyncState("pulling");
        try {
          const remote = await repository.pull();
          if (remote) {
            const saved = isAuthenticated && hasLocalData ? await repository.loadSyncBase() : null;
            const current = dataRef.current || d;
            let mergedState;
            let conflicts = [];
            if (isAuthenticated) {
              const base = saved?.state || null;
              const result = mergeAppStates(
                base,
                hasLocalData ? syncableState(base ? current : d) : {},
                remote,
              );
              mergedState = rebaseEdits(d, current, result.state);
              conflicts = result.conflicts;
              repository.setRemoteBaseline(remote, repository.remoteRevision);
            } else {
              mergedState = rebaseEdits(d, current, uniscePreservando(d, remote));
            }
            const merged = normalize({ ...current, ...mergedState });
            if (conflicts.length) {
              setSyncConflicts({
                state: mergedState,
                conflicts,
                remoteState: remote,
                revision: repository.remoteRevision,
              });
            } else if (isAuthenticated
              ? !equalAppStates(syncableState(mergedState), remote)
              : !equalAppStates(syncableState(current), syncableState(d))) {
              needsInitialPush.current = true;
            }
            setData(merged);
            await repository.saveLocal(merged);
            if (isAuthenticated && !conflicts.length) await repository.saveSyncBase(remote);
            setSyncState("ok");
            setSyncError(null);
          } else {
            const ts = await repository.push(syncableState(d));
            setSyncState("ok");
            setSyncError(null);
            const next = { ...cfg, lastSync: ts };
            setSyncCfg(next);
            try {
              await storage?.set(SYNC_CFG_KEY, JSON.stringify(next));
            } catch {
              //ignore the exceptions
            }
            notify(isAuthenticated ? "Account inizializzato" : "Foglio inizializzato con i tuoi dati");
          }
        } catch (e) {
          setSyncState("error");
          setSyncError({
            message: e.message,
            hint: e.hint || "",
            retriable: e.retriable !== false,
          });
          if (isAuthenticated) {
            // gli invii successivi partono dall'ultima base: se il cloud è avanti, danno conflitto
            const saved = await repository.loadSyncBase();
            if (saved) repository.setRemoteBaseline(saved.state, saved.revision);
            needsPull.current = e.retriable !== false;
          }
        } finally {
          skipPush.current = true;
        }
      }
    })();
  }, [normalize, notify, isAuthenticated]);

  /* ---------- Config sync ---------- */
  const saveSyncCfg = useCallback(async (cfg) => {
    setSyncCfg(cfg);
    repository.setRemote(cfg);
    try {
      await storage?.set(SYNC_CFG_KEY, JSON.stringify(cfg));
    } catch {
      //ignore the exceptions
    }
  }, []);

  /* ---------- Push / Pull manuali ---------- */
  const pushNow = useCallback(
    async (state, silent) => {
      if (!repository.hasRemote || !state) return false;
      setSyncState("pushing");
      try {
        const ts = await repository.push(syncableState(state));
        setSyncState("ok");
        setSyncError(null);
        setPendingPush(false);
        setSyncCfg((c) => {
          const next = { ...c, lastSync: ts };
          storage?.set(SYNC_CFG_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        });
        if (!silent) notify(isAuthenticated ? "Account aggiornato" : "Foglio aggiornato");
        return true;
      } catch (e) {
        if (isAuthenticated && e.code === "SYNC_CONFLICT" && e.remoteState) {
          // la base di questa scheda: quella salvata nel browser è condivisa e può essere più nuova
          const baseState = repository.lastRemoteData ?? (await repository.loadSyncBase())?.state;
          const current = dataRef.current || state;
          const merge = mergeAppStates(
            baseState,
            syncableState(baseState ? current : state),
            e.remoteState,
          );
          const mergedState = rebaseEdits(state, current, merge.state);
          const merged = normalize({ ...current, ...mergedState });
          repository.setRemoteBaseline(e.remoteState, e.revision);
          if (!merge.conflicts.length) needsInitialPush.current = true;
          setData(merged);
          await repository.saveLocal(merged);
          setSyncState(merge.conflicts.length ? "error" : "ok");
          setSyncError(merge.conflicts.length ? {
            message: "Alcuni dati sono stati modificati su più dispositivi.",
            hint: "Risolvi i conflitti per completare la sincronizzazione.",
            retriable: false,
          } : null);
          setPendingPush(false);
          if (merge.conflicts.length) {
            setSyncConflicts({
              state: mergedState,
              conflicts: merge.conflicts,
              remoteState: e.remoteState,
              revision: e.revision,
            });
          }
          return false;
        }
        setSyncState("error");
        setPendingPush(true);
        setSyncError({
          message: e.message,
          hint: e.hint || "",
          retriable: e.retriable !== false,
        });
        if (!silent) notify("Sincronizzazione non riuscita");
        return false;
      }
    },
    [notify, isAuthenticated, normalize, setSyncError]
  );

  useEffect(() => {
    if (!needsInitialPush.current || !data || !loaded || syncConflicts) return;
    needsInitialPush.current = false;
    pushNow(data, true);
  }, [data, loaded, syncConflicts, pushNow]);

  const resolveSyncConflicts = useCallback(async (choices) => {
    if (!syncConflicts) return;
    const resolvedState = resolveAppStateConflicts(
      syncConflicts.state,
      syncConflicts.conflicts,
      choices,
    );
    const resolved = normalize({ ...data, ...resolvedState });
    repository.setRemoteBaseline(syncConflicts.remoteState, syncConflicts.revision);
    setSyncConflicts(null);
    setData(resolved);
    setPendingPush(true);
    await pushNow(resolved, true);
  }, [data, normalize, pushNow, syncConflicts]);

  const sendDebtReminderBatch = useCallback(async (creditIds, requestId) => {
    if (!user?.id) {
      throw new MailServiceError("AUTH_REQUIRED", "Accedi a un account Supabase per inviare i promemoria.");
    }
    const saved = await pushNow(data, true);
    if (!saved) {
      throw new MailServiceError("SYNC_FAILED", "Impossibile sincronizzare i dati prima dell’invio. Riprova quando la connessione è disponibile.");
    }
    return mailService.sendReminderBatch(creditIds, requestId);
  }, [data, pushNow, user?.id]);

  const pullNow = useCallback(async () => {
    if (!repository.hasRemote) {
      notify("Configura prima il collegamento in Impostazioni");
      return;
    }
    setSyncState("pulling");
    try {
      const start = dataRef.current;
      const known = repository.lastRemoteData;
      const remote = await repository.pull();
      needsPull.current = false;
      if (!remote) {
        notify(isAuthenticated ? "Account vuoto: nessun dato remoto" : "Il foglio è vuoto: invia prima i tuoi dati");
        setSyncState("ok");
        return;
      }
      const saved = isAuthenticated ? await repository.loadSyncBase() : null;
      const current = dataRef.current;
      let mergedState;
      let conflicts = [];
      if (isAuthenticated) {
        const base = known || saved?.state || null;
        const result = mergeAppStates(base, syncableState(base ? current : start), remote);
        mergedState = rebaseEdits(start, current, result.state);
        conflicts = result.conflicts;
        repository.setRemoteBaseline(remote, repository.remoteRevision);
      } else {
        mergedState = rebaseEdits(start, current, uniscePreservando(start, remote));
      }
      const merged = normalize({ ...current, ...mergedState });
      const differs = isAuthenticated
        ? !conflicts.length && !equalAppStates(syncableState(merged), remote)
        : !equalAppStates(syncableState(current), syncableState(start));
      if (differs) needsInitialPush.current = true;
      skipPush.current = true;
      setData(merged);
      await repository.saveLocal(merged);
      if (conflicts.length) {
        setSyncConflicts({
          state: mergedState,
          conflicts,
          remoteState: remote,
          revision: repository.remoteRevision,
        });
        setSyncState("error");
        setSyncError({
          message: "Alcuni dati sono stati modificati su più dispositivi.",
          hint: "Risolvi i conflitti per completare la sincronizzazione.",
          retriable: false,
        });
      } else {
        setSyncState("ok");
        setSyncError(null);
        if (isAuthenticated && !differs) await repository.saveSyncBase(remote);
      }
      setPendingPush(false);
      notify(isAuthenticated ? "Dati aggiornati dall’account" : "Dati aggiornati dal foglio");
    } catch (e) {
      setSyncState("error");
      setSyncError({
        message: e.message,
        hint: e.hint || "",
        retriable: e.retriable !== false,
      });
      notify(isAuthenticated ? "Lettura account non riuscita" : "Lettura dal foglio non riuscita");
    }
  }, [notify, normalize, isAuthenticated, setSyncError]);

  /* ---------- Autosave + backup rotativi ---------- */
  const saveCount = useRef(null);
  const writeBackup = useCallback(async (snapshot) => {
    let slot = 0;
    let oldest = null;
    for (let i = 0; i < 5; i++) {
      let ts = "";
      try {
        ts = JSON.parse((await storage.get(BACKUP_PREFIX + i)).value).ts || "";
      } catch {
        // posto libero o illeggibile: si riusa
      }
      if (oldest === null || ts < oldest) {
        oldest = ts;
        slot = i;
      }
    }
    await storage.set(BACKUP_PREFIX + slot, JSON.stringify({ ts: new Date().toISOString(), data: snapshot }));
  }, []);

  useEffect(() => {
    if (!data) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveState("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        // il contatore vive in un ref: non torna mai nello stato
        saveCount.current = (saveCount.current ?? data.saveCount ?? 0) + 1;
        const next = {
          ...data,
          saveCount: saveCount.current,
          savedAt: new Date().toISOString(),
        };
        await storage?.set(STORAGE_KEY, JSON.stringify(next));
        if (next.saveCount % 8 === 0) await writeBackup(next);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 600);
    return () => clearTimeout(saveTimer.current);
  }, [data, writeBackup]);

  /* ---------- Auto-push su Google Sheets ---------- */
  useEffect(() => {
    if (!data || !loaded || syncConflicts) return;
  if (skipPush.current) {
    skipPush.current = false;
    return;
  }
  if (!repository.hasRemote || !syncCfg.autoPush) return;
  const setupTimer = setTimeout(() => {
    setPendingPush(true);
    clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => pushNow(data, true), 2500);
  }, 0);
  return () => {
    clearTimeout(setupTimer);
    clearTimeout(pushTimer.current);
  };
}, [data, loaded, syncCfg.autoPush, syncCfg.url, pushNow, syncConflicts]);

  /* ---------- Ritorno online ---------- */
  useEffect(() => {
    const onOnline = () => {
      if (syncConflicts || !repository.hasRemote) return;
      if (needsPull.current) pullNow();
      else if (pendingPush) pushNow(data, true);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [pendingPush, data, pushNow, pullNow, syncConflicts]);

  const update = (fn) =>
    setData((d) => {
      if (!d) return d;
      const copy = typeof structuredClone === "function" 
        ? structuredClone(d) 
        : JSON.parse(JSON.stringify(d));
      return fn(copy);
    });

  /* ---------- Derivati ---------- */
  const txs = useMemo(
    () => (data ? data.transactions.filter((t) => !t.deletedAt) : []),
    [data]
  );
  const catById = useMemo(
    () =>
      Object.fromEntries((data?.categories || []).map((c) => [c.id, c])),
    [data]
  );
  const accById = useMemo(
    () => Object.fromEntries((data?.accounts || []).map((a) => [a.id, a])),
    [data]
  );

  const balances = useMemo(() => {
    const b = {};
    (data?.accounts || []).forEach((a) => (b[a.id] = a.saldoIniziale));
    const has = (id) => Object.prototype.hasOwnProperty.call(b, id);
    txs.forEach((t) => {
      if (t.tipo === "entrata") {
        if (has(t.conto)) b[t.conto] += t.importo;
      } else if (t.tipo === "spesa") {
        if (has(t.conto)) b[t.conto] -= t.importo;
      } else if (t.tipo === "trasferimento") {
        if (has(t.conto)) b[t.conto] -= t.importo;
        if (has(t.contoDest)) b[t.contoDest] += t.importo;
      }
    });
    return b;
  }, [txs, data]);

  const patrimonio = useMemo(
    () => Object.values(balances).reduce((s, v) => s + v, 0),
    [balances]
  );

  const investito = useMemo(
    () =>
      txs
        .filter(
          (t) =>
            t.tipo === "spesa" &&
            getTxGroup(t, catById) === "Investimenti"
        )
        .reduce((s, t) => s + t.importo, 0),
    [txs, catById]
  );

  useEffect(() => {
  if (!loaded || !data) return;
  if (data.settings?.lastDashboardMonth !== selMonth) {
    const timer = setTimeout(() => {
      update((d) => {
        if (!d.settings) d.settings = {};
        d.settings.lastDashboardMonth = selMonth;
        return d;
      });
    }, 0);
    return () => clearTimeout(timer);
  }
}, [selMonth, loaded, data]);

  const monthStats = useCallback(
    (mk) => {
      const mt = txs.filter((t) => monthKey(t.data) === mk);
      const entrate = mt
        .filter((t) => t.tipo === "entrata")
        .reduce((s, t) => s + t.importo, 0);
      const uscite = mt
        .filter(
          (t) =>
            t.tipo === "spesa" &&
            getTxGroup(t, catById) !== "Investimenti"
        )
        .reduce((s, t) => s + t.importo, 0);
      const inv = mt
        .filter(
          (t) =>
            t.tipo === "spesa" &&
            getTxGroup(t, catById) === "Investimenti"
        )
        .reduce((s, t) => s + t.importo, 0);
      return { entrate, uscite, inv, risparmio: entrate - uscite - inv, mt };
    },
    [txs, catById]
  );

  const cur = monthStats(selMonth);
  const prev = monthStats(addMonthsMk(selMonth, -1));

  const base0 = useMemo(
    () => (data?.accounts || []).reduce((s, a) => s + a.saldoIniziale, 0),
    [data]
  );

  const patAt = useCallback(
    (iso) =>
      base0 +
      txs
        .filter((t) => t.data <= iso)
        .reduce(
          (s, t) =>
            s +
            (t.tipo === "entrata"
              ? t.importo
              : t.tipo === "spesa"
              ? -t.importo
              : 0),
          0
        ),
    [base0, txs]
  );

  const anchorIso = isCurrentMonth ? todayISO() : endOfMonthIso(selMonth);
  const patrimonioShown = isCurrentMonth ? patrimonio : patAt(anchorIso);

  const wealthSeries = useCallback(
    (days, endIso) => {
      const start0 = (data?.accounts || []).reduce(
        (s, a) => s + a.saldoIniziale,
        0
      );
      const events = [...txs]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((t) => ({
          d: t.data,
          delta:
            t.tipo === "entrata"
              ? t.importo
              : t.tipo === "spesa"
              ? -t.importo
              : 0,
        }));
      const end = new Date(endIso + "T12:00:00");
      const out = [];
      const firstDate = new Date(end);
      firstDate.setDate(firstDate.getDate() - days);
      const firstIso = `${firstDate.getFullYear()}-${String(
        firstDate.getMonth() + 1
      ).padStart(2, "0")}-${String(firstDate.getDate()).padStart(2, "0")}`;
      let run = start0,
        ei = 0;
      while (ei < events.length && events[ei].d < firstIso)
        run += events[ei++].delta;
      for (let i = days; i >= 0; i--) {
        const d = new Date(end);
        d.setDate(d.getDate() - i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(d.getDate()).padStart(2, "0")}`;
        while (ei < events.length && events[ei].d <= iso)
          run += events[ei++].delta;
        out.push({
          giorno: d.toLocaleDateString("it-IT", {
            day: "2-digit",
            month: "short",
          }),
          iso,
          valore: Math.round(run),
        });
      }
      return out.filter(
        (_, i) =>
          days <= 40 ||
          i % Math.ceil(days / 40) === 0 ||
          i === out.length - 1
      );
    },
    [txs, data]
  );

  const [chartRange, setChartRange] = useState(isCurrentMonth ? "MTD" : 30);

  const actualDays = useMemo(() => {
    if (chartRange === "MTD") {
      const endDate = new Date(anchorIso + "T12:00:00");
      return endDate.getDate() - 1;
    }
    if (chartRange === "all") {
      if (!txs || txs.length === 0) return 30;
      const oldestDate = new Date(txs[txs.length - 1].data);
      const endDate = new Date(anchorIso);
      const diffDays = Math.ceil(
        (endDate - oldestDate) / (1000 * 60 * 60 * 24)
      );
      return Math.max(diffDays, 30);
    }
    return chartRange;
  }, [chartRange, txs, anchorIso]);

  const series = useMemo(
    () => wealthSeries(actualDays, anchorIso),
    [wealthSeries, actualDays, anchorIso]
  );
  const deltaMese = cur.risparmio + cur.inv;

  /* ---------- Modalità Viaggio Rapida ---------- */
  const currentTrip = useMemo(() => {
    if (!data?.settings?.travelMode || !data?.trips) return null;
    const oggi = todayISO();
    return data.trips.find(
      (t) => t.partenza <= oggi && (!t.ritorno || t.ritorno >= oggi)
    );
  }, [data]);

  const saveQuickTripExp = (e) => {
    const id = uid();
    const trip = quickTripExpense.trip;
    update((d) => {
      const category = ensureTravelCategory(d);
      d.transactions.unshift({
        id,
        tipo: "spesa",
        importo: Number(e.importo),
        data: e.data,
        categoria: category.id,
        sottocategoria: e.sottocategoria,
        conto: e.conto,
        metodo: e.metodo,
        note: e.descrizione ? `${trip.nome}: ${e.descrizione}` : trip.nome,
        ricevuta: e.ricevuta,
        tags: ["viaggio"],
        tripId: trip.id,
      });
      d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      return d;
    });
    setQuickTripExpense(null);
    notify("Spesa di viaggio aggiunta!");
  };

  /* ---------- Insight ---------- */
  const insights = useMemo(() => {
    const out = [];
    const spendBy = (stats) => {
      const m = {};
      stats.mt
        .filter((t) => t.tipo === "spesa")
        .forEach((t) => (m[t.categoria] = (m[t.categoria] || 0) + t.importo));
      return m;
    };
    const c = spendBy(cur),
      p = spendBy(prev);
    let best = null;
    Object.keys(c).forEach((k) => {
      if (p[k] > 20) {
        const diff = ((c[k] - p[k]) / p[k]) * 100;
        if (!best || Math.abs(diff) > Math.abs(best.diff))
          best = { k, diff };
      }
    });
    if (best)
      out.push(
        best.diff > 0
          ? `Hai speso il ${Math.round(best.diff)}% in più in ${
              catById[best.k]?.nome
            } rispetto al mese precedente.`
          : `Ottimo: −${Math.round(-best.diff)}% in ${
              catById[best.k]?.nome
            } rispetto al mese precedente.`
      );
    if (cur.entrate > 0)
      out.push(
        `Tasso di risparmio del mese: ${Math.round(
          ((cur.risparmio + cur.inv) / cur.entrate) * 100
        )}% delle entrate.`
      );
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    if (top)
      out.push(
        `${catById[top[0]]?.icona || ""} ${
          catById[top[0]]?.nome
        } è la categoria più costosa del mese (${eur(top[1])}).`
      );
    return out;
  }, [cur, prev, catById]);

  /* ---------- Azioni ---------- */
  const saveTx = (tx) => {
    update((d) => {
      if (tx.id) {
        const i = d.transactions.findIndex((t) => t.id === tx.id);
        if (i >= 0) d.transactions[i] = tx;
        else d.transactions.unshift(tx);
      } else {
        tx.id = uid();
        d.transactions.unshift(tx);
      }
      d.transactions.sort((a, b) => b.data.localeCompare(a.data));
      return d;
    });
    setTxModal(null);
    notify(
      tx.tipo === "trasferimento"
        ? "Trasferimento salvato"
        : tx.tipo === "entrata"
        ? "Entrata salvata"
        : "Spesa salvata"
    );
  };

  const softDelete = (id, onSuccess) => {
    const doDelete = () => {
      update((d) => {
        const t = d.transactions.find((x) => x.id === id);
        if (t) t.deletedAt = new Date().toISOString();
        return d;
      });
      notify("Spostato nel cestino");
      if (onSuccess) onSuccess();
    };

    const isIOS =
      typeof navigator !== "undefined" &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

    if (isIOS) {
      if (
        window.confirm(
          "Spostare questo movimento nel cestino? Potrai ripristinarlo in qualsiasi momento."
        )
      ) {
        doDelete();
      }
    } else {
      setConfirmDlg({
        msg: "Spostare questo movimento nel cestino? Potrai ripristinarlo in qualsiasi momento.",
        onOk: doDelete,
      });
    }
  };

  const restoreTx = (id) => {
    update((d) => {
      const t = d.transactions.find((x) => x.id === id);
      if (t) delete t.deletedAt;
      return d;
    });
    notify("Movimento ripristinato");
  };

  const hardDelete = (id) => {
    const doDelete = () => {
      update((d) => {
        d.transactions = d.transactions.filter((x) => x.id !== id);
        return d;
      });
      notify("Eliminato definitivamente");
    };

    const isIOS =
      typeof navigator !== "undefined" &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

    const messaggio =
      "Eliminare definitivamente? Questa azione non è reversibile.";

    if (isIOS) {
      if (window.confirm(messaggio)) {
        doDelete();
      }
    } else {
      setConfirmDlg({
        msg: messaggio,
        onOk: doDelete,
      });
    }
  };

  /* ---------- Backup / Export / Import ---------- */
  const [backups, setBackups] = useState([]);
  const loadBackups = useCallback(async () => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      try {
        const r = await storage?.get(BACKUP_PREFIX + i);
        if (r?.value) {
          const b = JSON.parse(r.value);
          out.push({
            slot: i,
            ts: b.ts,
            n: b.data.transactions.length,
          });
        }
      } catch {
        //ignore the exceptions
      }
    }
    setBackups(out.sort((a, b) => b.ts.localeCompare(a.ts)));
  }, []);

  useEffect(() => {
  if (page === "impostazioni") {
    const timer = setTimeout(() => {
      loadBackups();
    }, 0);

    return () => clearTimeout(timer);
  }
}, [page, loadBackups]);

  const manualBackup = async () => {
    try {
      await writeBackup(data);
      notify("Backup creato");
      loadBackups();
      return true;
    } catch {
      notify("Errore durante il backup");
      return false;
    }
  };

  /* ---------- Backup vecchi: completa i campi e converte le spese di viaggio ---------- */
  const fromBackup = (raw) =>
    normalize(convertTripExpenses({ ...freshData(false), ...raw, version: DATA_VERSION }));

  const restoreBackup = (slot) =>
    setConfirmDlg({
      msg: "Ripristinare questo backup? I dati attuali verranno sostituiti.",
      onOk: async () => {
        try {
          const r = await storage?.get(BACKUP_PREFIX + slot);
          const b = JSON.parse(r.value);
          setData(fromBackup(b.data));
          notify("Backup ripristinato");
        } catch {
          notify("Impossibile leggere il backup");
        }
      },
    });

  const download = (name, content, type) => {
    const blob =
      content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportJSON = () =>
    download(
      `C.A.R.O.L.-backup-${todayISO()}.json`,
      JSON.stringify(data, null, 2),
      "application/json"
    );

  const exportCSV = () => {
    const rows = [
      [
        "Data",
        "Tipo",
        "Categoria",
        "Conto",
        "Importo",
        "Metodo",
        "Note",
        "Tag",
      ],
    ];
    txs.forEach((t) =>
      rows.push([
        t.data,
        t.tipo,
        catById[t.categoria]?.nome || "",
        accById[t.conto]?.nome || "",
        String(t.importo).replace(".", ","),
        t.metodo || "",
        (t.note || "").replace(/;/g, ","),
        (t.tags || []).join("|"),
      ])
    );
    download(
      `C.A.R.O.L.-movimenti-${todayISO()}.csv`,
      "\uFEFF" + rows.map((r) => r.join(";")).join("\n"),
      "text/csv"
    );
  };

  const exportXLSX = () => {
    if (typeof window.XLSX === "undefined") {
      notify("Libreria XLSX non ancora caricata");
      return;
    }
    const wb = window.XLSX.utils.book_new();
    const movRows = txs.map((t) => ({
      Data: t.data,
      Tipo: t.tipo,
      Categoria: catById[t.categoria]?.nome || "",
      Gruppo: getTxGroup(t, catById) || "",
      Conto: accById[t.conto]?.nome || "",
      Importo: t.tipo === "spesa" ? -t.importo : t.importo,
      Metodo: t.metodo || "",
      Note: t.note || "",
    }));
    window.XLSX.utils.book_append_sheet(
      wb,
      window.XLSX.utils.json_to_sheet(movRows),
      "Movimenti"
    );
    const contiRows = (data.accounts || []).map((a) => ({
      Conto: a.nome,
      Tipo: a.tipo,
      "Saldo iniziale": a.saldoIniziale,
      "Saldo attuale": Math.round((balances[a.id] || 0) * 100) / 100,
    }));
    window.XLSX.utils.book_append_sheet(
      wb,
      window.XLSX.utils.json_to_sheet(contiRows),
      "Conti"
    );
    const months = [...new Set(txs.map((t) => monthKey(t.data)))].sort();
    const riep = months.map((mk) => {
      const s = monthStats(mk);
      return {
        Mese: mk,
        Entrate: s.entrate,
        Uscite: s.uscite,
        Investimenti: s.inv,
        Risparmio: s.risparmio,
      };
    });
    window.XLSX.utils.book_append_sheet(
      wb,
      window.XLSX.utils.json_to_sheet(riep),
      "Riepilogo"
    );
    const out = window.XLSX.write(wb, { bookType: "xlsx", type: "array" });
    download(
      `C.A.R.O.L.-report-${todayISO()}.xlsx`,
      new Blob([out], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
  };

  const importJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.transactions)) throw new Error();
        setConfirmDlg({
          msg: `Importare ${parsed.transactions.length} movimenti? I dati attuali verranno sostituiti (viene creato un backup automatico prima).`,
          onOk: async () => {
            if (!(await manualBackup())) return;
            setData(fromBackup(parsed));
            notify("Dati importati");
          },
        });
      } catch {
        notify("File non valido: atteso un backup JSON di C.A.R.O.L.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  /* ---------- Command palette Shortcuts ---------- */
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
      if (e.key === "Escape") {
        setPalette(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const NAV = useMemo(() => [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4"/> },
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
    { id: "impostazioni", label: "Impostazioni", icon: <Settings className="w-4 h-4"/> },
  ], []);

  const orderedNav = useMemo(() => {
    const saved = (data?.settings?.navOrder || []).filter((id) =>
      NAV.some((n) => n.id === id)
    );
    const missing = NAV.filter((n) => !saved.includes(n.id)).map((n) => n.id);
    return [...saved, ...missing]
      .map((id) => NAV.find((n) => n.id === id))
      .filter(Boolean);
  }, [data, NAV]);

  const saveNavOrder = (next) => {
    update((d) => {
      if (!d.settings) d.settings = {};
      d.settings.navOrder = next;
      return d;
    });
  };

  const swapNavItems = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setNavEntranceComplete(true);
    const ids = orderedNav.map((n) => n.id);
    const sourceIndex = ids.indexOf(sourceId);
    const targetIndex = ids.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const next = [...ids];
    [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];

    saveNavOrder(next);
    setDraggedNavId(null);
    setDesktopNavDropTarget(null);
    setMobileDropTarget(null);
  };

  const startDesktopNavDrag = (event, sourceId) => {
    if (!event.isPrimary || event.pointerType === "touch" || event.button !== 0) return;

    const drag = {
      sourceId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      targetId: null,
      timer: null,
    };
    desktopNavDragRef.current = drag;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.timer = window.setTimeout(() => {
      if (desktopNavDragRef.current !== drag) return;
      drag.active = true;
      setNavEntranceComplete(true);
      setDraggedNavId(sourceId);
    }, 300);
  };

  const handleDesktopNavPointerMove = (event) => {
    const drag = desktopNavDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 10) {
        window.clearTimeout(drag.timer);
        desktopNavDragRef.current = null;
      }
      return;
    }

    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest?.("[data-desktop-nav-id]");
    const targetId = target?.dataset.desktopNavId;
    drag.targetId = targetId && targetId !== drag.sourceId ? targetId : null;
    setDesktopNavDropTarget((current) => current === drag.targetId ? current : drag.targetId);
  };

  const finishDesktopNavDrag = (event, cancelled = false) => {
    const drag = desktopNavDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    window.clearTimeout(drag.timer);
    desktopNavDragRef.current = null;
    if (!drag.active) return;

    if (!cancelled && drag.targetId) swapNavItems(drag.sourceId, drag.targetId);
    setDraggedNavId(null);
    setDesktopNavDropTarget(null);
    suppressDesktopNavClickRef.current = true;
    window.clearTimeout(desktopNavClickResetRef.current);
    desktopNavClickResetRef.current = window.setTimeout(() => {
      suppressDesktopNavClickRef.current = false;
    }, 250);
  };

  useEffect(() => {
    mobileNavReorderRef.current = swapNavItems;
  });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const grid = mobileNavGridRef.current;
    if (!grid) return undefined;

    const resetClickSuppression = () => {
      suppressMobileNavClickRef.current = true;
      window.clearTimeout(mobileNavClickResetRef.current);
      mobileNavClickResetRef.current = window.setTimeout(() => {
        suppressMobileNavClickRef.current = false;
      }, 250);
    };

    const cancelTouchDrag = () => {
      const drag = mobileTouchDragRef.current;
      if (drag?.timer) window.clearTimeout(drag.timer);
      mobileTouchDragRef.current = null;
      if (drag?.active) {
        resetClickSuppression();
        setDraggedNavId(null);
        setMobileDropTarget(null);
      }
    };

    const handleTouchStart = (event) => {
      if (event.touches.length !== 1) {
        cancelTouchDrag();
        return;
      }

      const item = event.target.closest?.("[data-mobile-nav-id]");
      if (!item || !grid.contains(item)) return;

      const touch = event.touches[0];
      const drag = {
        sourceId: item.dataset.mobileNavId,
        startX: touch.clientX,
        startY: touch.clientY,
        active: false,
        targetId: null,
        timer: null,
      };
      mobileTouchDragRef.current = drag;
      drag.timer = window.setTimeout(() => {
        if (mobileTouchDragRef.current !== drag) return;
        drag.active = true;
        suppressMobileNavClickRef.current = true;
        setDraggedNavId(drag.sourceId);
      }, 300);
    };

    const handleTouchMove = (event) => {
      const drag = mobileTouchDragRef.current;
      if (!drag || event.touches.length !== 1) {
        cancelTouchDrag();
        return;
      }

      const touch = event.touches[0];
      if (!drag.active) {
        if (Math.hypot(touch.clientX - drag.startX, touch.clientY - drag.startY) > 10) {
          window.clearTimeout(drag.timer);
          mobileTouchDragRef.current = null;
          resetClickSuppression();
        }
        return;
      }

      event.preventDefault();
      const gridRect = grid.getBoundingClientRect();
      if (
        touch.clientX < gridRect.left
        || touch.clientX > gridRect.right
        || touch.clientY < gridRect.top
        || touch.clientY > gridRect.bottom
      ) {
        drag.targetId = null;
        setMobileDropTarget(null);
        return;
      }

      const element = document.elementFromPoint(touch.clientX, touch.clientY);
      let target = element?.closest?.("[data-mobile-nav-id]");
      if (target?.dataset.mobileNavId === drag.sourceId) {
        drag.targetId = null;
        setMobileDropTarget(null);
        return;
      }

      if (!target || !grid.contains(target)) {
        let nearestDistance = Infinity;
        for (const candidate of grid.querySelectorAll("[data-mobile-nav-id]")) {
          if (candidate.dataset.mobileNavId === drag.sourceId) continue;
          const rect = candidate.getBoundingClientRect();
          const distanceX = Math.max(rect.left - touch.clientX, 0, touch.clientX - rect.right);
          const distanceY = Math.max(rect.top - touch.clientY, 0, touch.clientY - rect.bottom);
          const distance = distanceX ** 2 + distanceY ** 2;
          if (distance < nearestDistance) {
            nearestDistance = distance;
            target = candidate;
          }
        }
      }

      if (!target) return;
      const targetId = target.dataset.mobileNavId;
      drag.targetId = targetId;
      setMobileDropTarget((current) => (
        current?.navId === targetId && current.position === "swap"
          ? current
          : { navId: targetId, position: "swap" }
      ));
    };

    const handleTouchEnd = (event) => {
      const drag = mobileTouchDragRef.current;
      if (!drag) return;
      window.clearTimeout(drag.timer);
      mobileTouchDragRef.current = null;
      if (!drag.active) return;

      event.preventDefault();
      if (drag.targetId) {
        mobileNavReorderRef.current?.(drag.sourceId, drag.targetId);
      }
      setDraggedNavId(null);
      setMobileDropTarget(null);
      resetClickSuppression();
    };

    grid.addEventListener("touchstart", handleTouchStart, { passive: true });
    grid.addEventListener("touchmove", handleTouchMove, { passive: false });
    grid.addEventListener("touchend", handleTouchEnd, { passive: false });
    grid.addEventListener("touchcancel", cancelTouchDrag, { passive: true });

    return () => {
      grid.removeEventListener("touchstart", handleTouchStart);
      grid.removeEventListener("touchmove", handleTouchMove);
      grid.removeEventListener("touchend", handleTouchEnd);
      grid.removeEventListener("touchcancel", cancelTouchDrag);
      cancelTouchDrag();
    };
  }, [menuOpen]);

  useEffect(() => () => {
    window.clearTimeout(mobileNavClickResetRef.current);
    window.clearTimeout(desktopNavClickResetRef.current);
  }, []);

  const mainRef = useRef(null);

  useLayoutEffect(() => {
    if (!menuOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const trigger = menuTriggerRef.current;
    document.body.style.overflow = "hidden";
    menuCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  useLayoutEffect(() => {
    mainRef.current?.scrollTo({
      top: 0,
      behavior: "auto",
    });
  }, [page]);

  /* ---------- Skeleton loading ---------- */
  if (!data) {
    return (
      <div className="min-h-screen bg-[#0A0C12] p-4 pt-[max(1rem,env(safe-area-inset-top))] md:p-8">
        <StyleTag />
        <div className="w-full max-w-[2400px] mx-auto md:pl-56">
          <div className="skeleton h-4 w-24 rounded-md mb-2" />
          <div className="skeleton h-8 w-72 rounded-lg mb-6" />
          <div className="skeleton h-64 w-full rounded-2xl mb-5" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="skeleton h-20 rounded-2xl"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
          <div className="grid lg:grid-cols-5 gap-5">
            <div className="skeleton lg:col-span-3 h-72 rounded-2xl" />
            <div className="skeleton lg:col-span-2 h-72 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0C12] text-slate-200 font-body overflow-x-hidden">
      <StyleTag />
      {/* C.A.R.O.L. ambientale */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden>
        <div
          className="absolute -top-40 -left-40 w-140 h-140 rounded-full opacity-25 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, #6366F1, transparent 70%)",
            animation: "drift 26s ease-in-out infinite",
          }}
        />
        <div
          className="absolute top-1/3 -right-52 w-130 h-130 rounded-full opacity-20 blur-[130px]"
          style={{
            background:
              "radial-gradient(circle, #2DD4BF, transparent 70%)",
            animation: "drift 32s ease-in-out infinite reverse",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(139,157,249,0.06), transparent)",
          }}
        />
      </div>

      <div className="relative flex h-screen overflow-hidden">
        {/* Sidebar Desktop */}
        <aside className="hidden md:flex flex-col w-56 shrink-0 p-5 gap-1 border-r border-white/5 h-screen overflow-hidden transition-colors">
          <div
            className="flex items-center gap-2.5 mb-4 px-1"
            style={{ animation: "fadeUp .5s both" }}
          >
            <Logo size={34} />
            <div>
              <span className="font-display text-lg text-white tracking-tight leading-none block">
                C.A.R.O.L
              </span>
              <span className="text-[9px] uppercase tracking-[0.22em] text-slate-500">
                Assistant
              </span>
            </div>
          </div>
          {orderedNav.map((n) => (
            <button
              key={n.id}
              data-desktop-nav-id={n.id}
              onClick={(event) => {
                if (suppressDesktopNavClickRef.current) {
                  event.preventDefault();
                  event.stopPropagation();
                  suppressDesktopNavClickRef.current = false;
                  window.clearTimeout(desktopNavClickResetRef.current);
                  return;
                }
                setPage(n.id);
              }}
              onPointerDown={(event) => startDesktopNavDrag(event, n.id)}
              onPointerMove={handleDesktopNavPointerMove}
              onPointerUp={finishDesktopNavDrag}
              onPointerCancel={(event) => finishDesktopNavDrag(event, true)}
              onAnimationEnd={(event) => {
                if (n.id === NAV[NAV.length - 1].id && event.animationName === "fadeUp") {
                  setNavEntranceComplete(true);
                }
              }}
              aria-description="Tieni premuto e trascina sopra un'altra voce per invertirle; fai clic per aprire la sezione."
              className={`relative flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-200 ${
                page === n.id
                  ? "bg-white/8 text-white font-medium active-nav-btn"
                : "text-slate-400 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
              } ${draggedNavId === n.id ? "cursor-grabbing opacity-50" : "cursor-grab"} ${
                desktopNavDropTarget === n.id ? "ring-1 ring-indigo-300/70 bg-indigo-400/10" : ""
              } select-none`}
              style={{
                animationName: navEntranceComplete ? "none" : "fadeUp",
                animationDuration: "0.5s",
                animationFillMode: "both",
                animationDelay: `${60 + NAV.findIndex((item) => item.id === n.id) * 40}ms`,
              }}
            >
              {page === n.id && (
                <span
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-0.75 h-4 rounded-full bg-linear-to-b from-indigo-300 to-teal-300"
                  style={{ animation: "fadeIn .25s both" }}
                />
              )}
              <span
                className={`text-base transition-opacity ${
                  page === n.id ? "opacity-100" : "opacity-60"
                }`}
              >
                {n.icon}
              </span>
              {n.label}
            </button>
          ))}
          <div className="mt-auto px-2">
            <button
              onClick={() => setPalette(true)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-400 hover:bg-white/10 transition-all"
            >
              <span>Cerca ovunque</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[10px]">
                ⌘K
              </kbd>
            </button>
            {user && onSignOut && (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <div className="flex items-center gap-2">
                  <AccountIdentity user={user} />
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Esci dall’account"
                    title="Esci dall’account"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-rose-400/10 hover:text-rose-200"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {signOutError && (
                  <p role="alert" className="mt-2 text-[11px] text-rose-300">
                    {signOutError}
                  </p>
                )}
              </div>
            )}
            <div className="mt-3">
              <PersistenceStatus
                saveState={saveState}
                syncState={syncState}
                pendingPush={pendingPush}
                lastSync={syncCfg.lastSync}
                hasRemote={repository.hasRemote}
                onRefresh={pullNow}
              />
            </div>
          </div>
        </aside>
        {/* Notch / Dynamic Island Blur Overlay */}
        <div className="md:hidden fixed top-0 inset-x-0 h-[env(safe-area-inset-top,20px)] bg-[#0A0C12]/80 backdrop-blur-md z-50 pointer-events-none" />
        {/* Main Content Area */}
        <main
          ref={mainRef}
          className="main-pad flex-1 min-w-0 h-screen overflow-y-auto overflow-x-hidden p-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:p-8 md:pt-8"
        >
          <div
            key={page}
            style={{ animation: "pageIn .32s cubic-bezier(.22,1,.36,1)" }}
          >
            {syncError && (
              <div
                className="mb-4 rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] p-4 flex flex-wrap items-center gap-3"
                style={{ animation: "fadeUp .35s both" }}
              >
                <span className="text-lg">⚠</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-rose-200">{syncError.message}</p>
                  {syncError.hint && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {syncError.hint}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-1">
                    I tuoi dati restano al sicuro in locale: nulla è andato
                    perso.
                  </p>
                </div>
                <div className="flex gap-2">
                  {syncError.retriable && (
                    <BtnGhost
                      onClick={() => pushNow(data)}
                      disabled={syncState === "pushing"}
                      className="py-1.5! text-xs!"
                    >
                      {syncState === "pushing" ? "Invio…" : "Riprova"}
                    </BtnGhost>
                  )}
                  <button
                    onClick={() => setSyncError(null)}
                    className="text-xs text-slate-500 hover:text-white px-2 transition-colors"
                  >
                    Chiudi
                  </button>
                </div>
              </div>
            )}

            <ErrorBoundary
              key={page}
              fallback={() => (
                <div
                  role="alert"
                  className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center"
                >
                  <p className="text-sm text-rose-200">
                    Non è stato possibile aprire questa sezione.
                  </p>
                  <button
                    type="button"
                    className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition-colors hover:bg-white/10"
                    onClick={() => setPage("dashboard")}
                  >
                    Torna alla dashboard
                  </button>
                </div>
              )}
            >
              <Suspense
                fallback={
                  <div
                    role="status"
                    className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-slate-400"
                  >
                    <Spinner />
                    Caricamento sezione…
                  </div>
                }
              >
            {page === "dashboard" && (
              <Dashboard
                {...{
                  patrimonio: patrimonioShown,
                  isCurrentMonth,
                  selMonth,
                  setSelMonth,
                  deltaMese,
                  cur,
                  prev,
                  series,
                  chartRange,
                  setChartRange,
                  txs,
                  catById,
                  accById,
                  insights,
                  investito,
                  data,
                  update,
                  setTxModal,
                  softDelete,
                  setPage,
                }}
              />
            )}
            {page === "movimenti" && (
              <Movimenti
                {...{ txs, catById, accById, data, setTxModal, softDelete }}
              />
            )}
            {page === "ricorrenti" && (
              <Ricorrenti {...{ data, update, notify, setConfirmDlg, quickCreate }} />
            )}
            {page === "crediti" && (
              <Crediti
                {...{ data, update, notify, setConfirmDlg, quickCreate, user, sendDebtReminderBatch }}
                openSettings={() => setPage("impostazioni")}
              />
            )}
            {page === "rubrica" && (
              <Rubrica {...{ data, update, notify, setConfirmDlg }} />
            )}
            {page === "budget" && (
              <BudgetPage {...{ data, update, cur, catById, notify }} />
            )}
            {page === "categorie" && (
              <CategoriePage
                {...{
                  data,
                  update,
                  notify,
                  setConfirmDlg,
                  txs,
                  setCatEditor,
                }}
              />
            )}
            {page === "conti" && (
              <Conti
                {...{ data, balances, update, notify, setConfirmDlg, quickCreate }}
                txsAll={txs}
                onTransfer={() => setTxModal({ tipo: "trasferimento" })}
              />
            )}
            {page === "viaggi" && (
              <ViaggiPage
                {...{ data, update, notify, setConfirmDlg, catById, quickCreate }}
              />
            )}
            {page === "investimenti" && (
              <InvestimentiPage
                {...{ data, update, notify, setConfirmDlg }}
              />
            )}
            {page === "carriera" && (
              <CarrieraPage
                {...{ data, update, notify, setConfirmDlg }}
              />
            )}
            {page === "report" && (
              <Report
                {...{ txs, catById, monthStats, patrimonio, data, update }}
              />
            )}
            {page === "obiettivi" && (
              <Obiettivi {...{ data, update, notify, setConfirmDlg, quickCreate }} />
            )}
            {page === "impostazioni" && (
              <Impostazioni
                {...{
                  data,
                  update,
                  backups,
                  manualBackup,
                  restoreBackup,
                  exportJSON,
                  exportCSV,
                  exportXLSX,
                  importJSON,
                  restoreTx,
                  hardDelete,
                  catById,
                  notify,
                  setConfirmDlg,
                  setData,
                  syncCfg,
                  saveSyncCfg,
                  syncState,
                  pushNow,
                  pullNow,
                  pendingPush,
                  user,
                  mailConnectionError,
                  mailSettingsRevision,
                  onSignOut,
                  signOutError,
                }}
              />
            )}
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* Menu mobile in formato bottom sheet */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-[85] flex items-end justify-center">
          <button
            type="button"
            aria-label="Chiudi menu"
            className="absolute inset-0 w-full border-0 bg-black/60 p-0 backdrop-blur-sm"
            style={{ animation: "fadeIn .2s both" }}
            onClick={() => setMenuOpen(false)}
          />
          <section
            ref={menuSheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-menu-title"
            className="relative z-10 flex max-h-[88svh] w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-white/10 glass-strong shadow-2xl"
            style={{
              animation: "sheetIn .3s cubic-bezier(.22,1,.36,1) both",
              paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
            }}
          >
            <div className="shrink-0 px-4 pb-3 pt-3">
              <button
                type="button"
                className="modal-drag-handle mx-auto mb-4 flex w-full shrink-0 items-center justify-center border-0 bg-transparent p-0"
                style={{ height: 24 }}
                aria-label="Trascina verso il basso per chiudere il menu"
                {...menuDragHandleProps}
              >
                <span className="h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
              </button>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    C.A.R.O.L
                  </p>
                  <h2 id="mobile-menu-title" className="mt-0.5 text-xl font-semibold text-white">
                    Navigazione
                  </h2>
                  <p className="mt-0.5 hidden truncate text-xs text-slate-400 min-[360px]:block">
                    Sezione attuale: {orderedNav.find((n) => n.id === page)?.label || "Dashboard"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setPalette(true);
                    }}
                    aria-label="Cerca ovunque"
                    title="Cerca ovunque"
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-white/5 text-slate-300 transition-colors hover:bg-white/10 active:bg-white/15"
                  >
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    ref={menuCloseRef}
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Chiudi menu"
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-white/5 text-slate-300 transition-colors active:bg-white/10"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>

            <nav
              aria-label="Sezioni dell'app"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4"
            >
              <div ref={mobileNavGridRef} className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                {orderedNav.map((n) => (
                  <div key={n.id} className="min-w-0">
                    <button
                      type="button"
                      data-mobile-nav-id={n.id}
                      data-dragging={draggedNavId === n.id ? "true" : undefined}
                      data-drop-position={mobileDropTarget?.navId === n.id ? mobileDropTarget.position : undefined}
                      onClick={(event) => {
                        if (suppressMobileNavClickRef.current) {
                          event.preventDefault();
                          event.stopPropagation();
                          suppressMobileNavClickRef.current = false;
                          window.clearTimeout(mobileNavClickResetRef.current);
                          return;
                        }
                        setPage(n.id);
                        setMenuOpen(false);
                      }}
                      aria-current={page === n.id ? "page" : undefined}
                      aria-description="Tieni premuto e trascina per riordinare; tocca per aprire la sezione."
                      className={`mobile-nav-sort-item flex min-h-[68px] w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors active:scale-[0.98] ${
                        page === n.id
                          ? "border-indigo-400/40 bg-indigo-500/15 text-white"
                          : "border-white/10 bg-white/5 text-slate-300 active:bg-white/10"
                      }`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-slate-200">
                        {n.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{n.label}</span>
                    </button>
                  </div>
                ))}
              </div>
            </nav>

            <div className="shrink-0 border-t border-white/10 px-4 pt-3">
              {user && onSignOut && (
                <div className="mb-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center gap-3">
                    <AccountIdentity user={user} />
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-medium text-slate-200 transition-colors active:bg-rose-400/10 active:text-rose-200"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Esci
                    </button>
                  </div>
                  {signOutError && (
                    <p role="alert" className="mt-2 text-xs text-rose-300">
                      {signOutError}
                    </p>
                  )}
                </div>
              )}
              <PersistenceStatus
                saveState={saveState}
                syncState={syncState}
                pendingPush={pendingPush}
                lastSync={syncCfg.lastSync}
                hasRemote={repository.hasRemote}
                onRefresh={pullNow}
              />
            </div>
          </section>
        </div>
      )}

      {/* Contenitore Inferiore Mobile (Stile Card + High Blur) */}
      <div
        className="md:hidden fixed left-0 right-0 w-full px-6 z-40 flex gap-2.5 items-stretch transition-all"
        style={{
          bottom: "max(1rem, env(safe-area-inset-bottom))",
        }}
      >
        {/* Nav Bassa Mobile (80% larghezza) */}
        <nav className="mobile-liquid-nav flex-1 h-14 bg-white/3 border border-white/10 backdrop-blur-xl rounded-full flex justify-around items-center px-2">
          {orderedNav.slice(0,4)
            .map((n) => (
              <button
                key={n.id}
                onClick={() => setPage(n.id)}
                aria-label={n.label}
                aria-current={page === n.id ? "page" : undefined}
                className={`flex-1 h-10 rounded-full grid place-items-center transition-all ${
                  page === n.id
                    ? "bg-white/10 text-teal-300 border border-white/15 shadow-sm scale-105"
                    : "text-slate-400 hover:text-white hover:bg-white/5 active:scale-90"
                }`}
              >
                <span className="w-5 h-5 flex items-center justify-center">
                  {n.icon}
                </span>
              </button>
            ))}
          <button
            onClick={() => setMenuOpen(true)}
            ref={menuTriggerRef}
            aria-label="Apri menu"
            className="grid h-10 flex-1 place-items-center rounded-full text-slate-400 transition-all hover:bg-white/5 hover:text-white active:scale-90"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
        </nav>

        {/* FAB Dinamico (Stile Card + High Blur) */}
        {currentTrip ? (
          /* FAB Viaggio Rapido */
          <button
            onClick={() => setQuickTripExpense({ trip: currentTrip })}
            className="mobile-liquid-fab mobile-liquid-fab--teal w-14 h-14 rounded-full bg-teal-500/15 border border-teal-400/30 backdrop-blur-xl text-teal-300 shadow-xl shadow-teal-500/10 hover:bg-teal-500/25 active:scale-95 transition-all grid place-items-center shrink-0 px-2"
            title={`Aggiungi spesa a ${currentTrip.nome}`}
          >
            <Plane className="w-6 h-6 stroke-[2.2]"/>
          </button>
        ) : (
          /* FAB Principale (Standard) */
          <button
            onClick={() => setTxModal({})}
            className="mobile-liquid-fab mobile-liquid-fab--violet w-14 h-14 rounded-full bg-indigo-500/15 border border-indigo-400/30 backdrop-blur-xl text-indigo-300 shadow-xl shadow-indigo-500/10 hover:bg-indigo-500/25 active:scale-95 transition-all grid place-items-center shrink-0 px-2"
            title="Nuovo movimento"
          >
            <Plus className="w-6 h-6 stroke-[2.2]" />
          </button>
        )}
      </div>

      {/* FAB Standalone per Desktop (Visibile solo da md in su) */}
      <div className="hidden md:block fixed right-8 bottom-8 z-40">
        {currentTrip ? (
          <button
            onClick={() => setQuickTripExpense({ trip: currentTrip })}
            className="w-14 h-14 rounded-2xl bg-teal-500/15 border border-teal-400/30 backdrop-blur-xl text-teal-300 shadow-xl shadow-teal-500/20 hover:bg-teal-500/25 hover:scale-105 active:scale-95 transition-all grid place-items-center"
            title={`Aggiungi spesa a ${currentTrip.nome}`}
          >
            <Plane className="w-6 h-6 stroke-[2.2]">
            </Plane>
          </button>
        ) : (
          <button
            onClick={() => setTxModal({})}
            className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 backdrop-blur-xl text-indigo-300 shadow-xl shadow-indigo-500/20 hover:bg-indigo-500/25 hover:scale-105 active:scale-95 transition-all grid place-items-center"
            title="Nuovo movimento"
          >
            <Plus className="w-6 h-6 stroke-[2.2]"/>
          </button>
        )}
      </div>

      {/* Toast Notifiche */}
      {toast && (
        <div
          className="fixed top-5 left-1/2 -translate-x-1/2 z-120 glass-strong rounded-xl px-4 py-2.5 text-sm text-white flex items-center gap-2 shadow-xl"
          style={{
            animation: "slideDown .35s cubic-bezier(.22,1,.36,1) both",
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          {toast}
        </div>
      )}

      {/* Modali Globali */}
      {quickTripExpense && (
        <Suspense fallback={null}>
          <TripExpenseModal
            open={!!quickTripExpense}
            exp={null}
            trip={quickTripExpense.trip}
            accounts={data?.accounts || []}
            categories={data?.categories || []}
            onClose={() => setQuickTripExpense(null)}
            onSave={saveQuickTripExp}
          />
        </Suspense>
      )}

      <TxModal
        open={!!txModal}
        tx={txModal}
        onClose={() => setTxModal(null)}
        onSave={saveTx}
        data={data}
        setCatEditor={setCatEditor}
        onDelete={softDelete}
      />

      {catEditor && (
        <Suspense fallback={null}>
          <CatModal
            open
            cat={catEditor.cat}
            prefillName={catEditor.prefillName}
            prefillGroup={catEditor.prefillGroup}
            onClose={() => setCatEditor(null)}
            data={data}
            update={update}
            notify={notify}
            setConfirmDlg={setConfirmDlg}
            onSaved={(id) => {
              catEditor?.onDone?.(id);
              setCatEditor(null);
            }}
          />
        </Suspense>
      )}

      <Modal
        open={!!confirmDlg}
        onClose={() => setConfirmDlg(null)}
        title="Conferma"
      >
        <p className="text-sm text-slate-300 mb-5">{confirmDlg?.msg}</p>
        <div className="modal-actions flex gap-3 justify-end">
          <BtnGhost onClick={() => setConfirmDlg(null)}>Annulla</BtnGhost>
          <BtnPrimary
            autoFocus
            onClick={() => {
              confirmDlg.onOk();
              setConfirmDlg(null);
            }}
          >
            Conferma
          </BtnPrimary>
        </div>
      </Modal>

      {syncConflicts && (
        <SyncConflictDialog
          conflicts={syncConflicts.conflicts}
          onResolve={resolveSyncConflicts}
        />
      )}

      <CommandPalette
        open={palette}
        onClose={() => setPalette(false)}
        setPage={setPage}
        txs={txs}
        credits={data?.credits || []}
        catById={catById}
        accById={accById}
        onCreate={(type) => {
          if (type === "conto") {
            setPage("conti");
            setQuickCreate({ type, nonce: Date.now() });
          } else if (type === "viaggio") {
            setPage("viaggi");
            setQuickCreate({ type, nonce: Date.now() });
          } else if (type === "credito") {
            setPage("crediti");
            setQuickCreate({ type, nonce: Date.now() });
          } else if (type === "ricorrente") {
            setPage("ricorrenti");
            setQuickCreate({ type, nonce: Date.now() });
          } else if (type === "categoria") {
            setPage("categorie");
            setCatEditor({});
          } else if (type === "obiettivo") {
            setPage("obiettivi");
            setQuickCreate({ type, nonce: Date.now() });
          }
        }}
        onEdit={(typeOrTx, credit) => {
          if (typeOrTx === "credito") {
            setPage("crediti");
            setQuickCreate({ type: "credito", creditId: credit.id, nonce: Date.now() });
          } else {
            setTxModal(typeOrTx);
          }
        }}
      />
    </div>
  );
}
