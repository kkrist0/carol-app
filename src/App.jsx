import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";

import { eur, todayISO, monthKey, addMonthsMk, endOfMonthIso, getTxGroup, uid, applyTheme, setGlobalCurrency, ensureTravelCategory } from "./utils/helpers";

import { DEFAULT_EXCHANGE_RATES, VIEW_MONTH_KEY } from "./config/constants";

// --- SERVIZI ---
import { balancesAt, countsFrom, keptContaDal, netDelta, netWorthAt, purgeableIds } from "./utils/finance";
import { repository } from "./services/repository";

// --- COMPONENTI UI COMUNI ---

import { BtnPrimary, BtnGhost } from "./components/ui/Buttons";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import Modal from "./components/ui/Modal";

// --- MODALI ---
import { TxModal } from "./components/shared/TxModal";

import { useSyncedData } from "./hooks/useSyncedData";
import { useBackups } from "./hooks/useBackups";
import { useNavOrder } from "./hooks/useNavOrder";

import { Sidebar } from "./components/layout/Sidebar";
import { MobileMenu } from "./components/layout/MobileMenu";
import { BottomBar } from "./components/layout/BottomBar";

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
  import("./pages/viaggi/TripExpenseModal").then((module) => ({ default: module.TripExpenseModal }))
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
import { Spinner } from "./components/ui/Spinner";
import { marketData } from "./services/markets";
import { TriangleAlert } from "lucide-react";
import { supabase, supabaseConfigured } from "./services/supabase";
import { AuthScreen } from "./components/auth/AuthScreen";
import { AccountSetup } from "./components/auth/AccountSetup";

import { MailServiceError, mailService } from "./services/mail";
import { rememberGoogleMailConsent } from "./services/googleMailAuth";
import { SyncConflictDialog } from "./components/layout/SyncConflictDialog";

function hasGoogleIdentity(user) {
  return user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google") ||
    user?.identities?.some((identity) => identity.provider === "google");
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
    Promise.all([repository.pullFirst(), repository.loadLegacyLocal()])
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
    return <div className="min-h-screen bg-page flex items-center justify-center text-sm text-muted">Caricamento account…</div>;
  }
  if (authError) {
    return <div role="alert" className="min-h-screen bg-page p-8 text-down">{authError}</div>;
  }
  if (passwordRecovery) {
    return <AuthScreen initialMode="new-password" onPasswordUpdated={() => setPasswordRecovery(false)} />;
  }
  if (session && (accountState.userId !== session.user.id || ["loading", "checking"].includes(accountState.status))) {
    return <div className="min-h-screen bg-page flex items-center justify-center text-sm text-muted">Caricamento account…</div>;
  }
  if (!session) return <AuthScreen />;
  if (accountState.status === "error") {
    return (
      <div role="alert" className="min-h-screen bg-page p-8 text-down">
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
          <p className="mt-4 text-sm text-muted">
            I dati legacy sono stati conservati; correggi le anomalie e riprova la migrazione.
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <BtnGhost onClick={() => window.location.reload()}>Riprova</BtnGhost>
          <BtnGhost onClick={signOut}>Esci</BtnGhost>
        </div>
        {signOutError && <p className="mt-2 text-sm">{signOutError}</p>}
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
        {signOutError && <p role="alert" className="fixed bottom-4 left-4 text-sm text-down">{signOutError}</p>}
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
  const [toast, setToast] = useState(null);
  const [txModal, setTxModal] = useState(null); // null | {} | tx
  const [catEditor, setCatEditor] = useState(null); // null | {cat?, prefillName?, prefillGroup?, onDone?}
  const [confirmDlg, setConfirmDlg] = useState(null); // {msg, onOk}
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTriggerRef = useRef(null);
  const closeMobileMenu = useCallback(() => setMenuOpen(false), []);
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

  const nowMk = monthKey(new Date());
  const [selMonth, setSelMonth] = useState(() => storage.peek(VIEW_MONTH_KEY) || nowMk);
  const isCurrentMonth = selMonth === nowMk;

  const [ rates, setRates] = useState(DEFAULT_EXCHANGE_RATES);
  const fetchedRatesRef = useRef(false);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const {
    loadError, data, setData, update, saveState, syncCfg, syncState, syncError, setSyncError,
    pendingPush, syncConflicts, pushNow, pullNow, resolveSyncConflicts, writeBackup,
  } = useSyncedData({ notify });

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
}, [setData]);

useEffect(() => {
  const selectedCurrency = data?.settings?.currency || "EUR";
  setGlobalCurrency(selectedCurrency, rates);
}, [data?.settings?.currency, rates]);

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

  const balances = useMemo(
    () => balancesAt(data?.accounts || [], txs, todayISO()),
    [txs, data]
  );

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
    storage.set(VIEW_MONTH_KEY, selMonth).catch(() => {});
  }, [selMonth]);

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

  // mai oltre oggi: i movimenti futuri entrano nel saldo quando arriva il loro giorno
  const patAt = useCallback(
    (iso) => {
      const today = todayISO();
      return netWorthAt(data?.accounts || [], txs, iso < today ? iso : today);
    },
    [data, txs]
  );

  const anchorIso = isCurrentMonth ? todayISO() : endOfMonthIso(selMonth);
  const patrimonioShown = isCurrentMonth ? patrimonio : patAt(anchorIso);

  const wealthSeries = useCallback(
    (days, endIso) => {
      const start0 = (data?.accounts || []).reduce(
        (s, a) => s + a.saldoIniziale,
        0
      );
      const known = balancesAt(data?.accounts || [], [], endIso);
      const today = todayISO();
      const events = txs
        .map((t) => ({ d: countsFrom(t), delta: netDelta(t, known) }))
        .filter((event) => event.d <= today)
        .sort((a, b) => a.d.localeCompare(b.d));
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
        contaDal: keptContaDal(e),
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
    if (!purgeableIds(data.transactions, data.credits).has(id)) {
      notify("È collegato a un credito aperto: resta nel cestino");
      return;
    }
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

  const { backups, manualBackup, restoreBackup, exportJSON, exportCSV, importJSON } = useBackups({
    data, setData, page, txs, catById, accById, notify, setConfirmDlg, writeBackup,
  });

  const { orderedNav, draggedNavId, desktop, mobile, mobileGridRef } = useNavOrder({ data, update, menuOpen });

  const mainRef = useRef(null);

  useLayoutEffect(() => {
    mainRef.current?.scrollTo({
      top: 0,
      behavior: "auto",
    });
  }, [page]);

  if (loadError) {
    return (
      <div role="alert" className="min-h-screen bg-page p-8 text-down">
        <p>Impossibile leggere i dati salvati in questo browser: {loadError}</p>
        <p className="mt-2 text-sm text-muted">Non è stato modificato nulla.</p>
        <BtnGhost className="mt-4" onClick={() => window.location.reload()}>Riprova</BtnGhost>
      </div>
    );
  }

  /* ---------- Skeleton loading ---------- */
  if (!data) {
    return (
      <div className="min-h-screen bg-page p-4 pt-[max(1rem,env(safe-area-inset-top))] md:p-8">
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
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="skeleton lg:col-span-3 h-72 rounded-2xl" />
            <div className="skeleton lg:col-span-2 h-72 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const navProps = {
    page,
    setPage,
    orderedNav,
    draggedNavId,
    user,
    onSignOut,
    signOutError,
    status: {
      saveState,
      syncState,
      pendingPush,
      lastSync: syncCfg.lastSync,
      hasRemote: repository.hasRemote,
      onRefresh: pullNow,
    },
  };
  const addProps = {
    trip: currentTrip,
    onAdd: () => setTxModal({}),
    onTripExpense: () => setQuickTripExpense({ trip: currentTrip }),
  };

  return (
    <div className="app-height bg-page text-ink font-body overflow-hidden">
      <div className="relative flex h-full overflow-hidden">
        <Sidebar {...navProps} desktop={desktop} />
        {/* Notch / Dynamic Island Blur Overlay */}
        <div className="status-scrim fixed top-0 inset-x-0 h-[env(safe-area-inset-top,0px)] bg-page z-50 pointer-events-none" />
        {/* Main Content Area */}
        <main
          ref={mainRef}
          className="main-pad flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden p-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] md:p-8 md:pt-[max(2rem,env(safe-area-inset-top,0px))] md:pr-[max(2rem,env(safe-area-inset-right,0px))]"
        >
          <div key={page}>
            {syncError && (
              <div
                className="mb-4 rounded-2xl border border-down/50 bg-down/10 p-4 flex flex-wrap items-center gap-3"
              >
                <TriangleAlert className="h-5 w-5 shrink-0 text-down" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{syncError.message}</p>
                  {syncError.hint && (
                    <p className="text-sm text-muted mt-0.5">
                      {syncError.hint}
                    </p>
                  )}
                  <p className="text-xs text-muted mt-1">
                    I tuoi dati restano al sicuro in locale: nulla è andato
                    perso.
                  </p>
                </div>
                <div className="flex gap-2">
                  {syncError.retriable && (
                    <BtnGhost
                      onClick={() => pushNow(data)}
                      disabled={syncState === "pushing"}
                      className="py-1.5!"
                    >
                      {syncState === "pushing" ? "Invio…" : "Riprova"}
                    </BtnGhost>
                  )}
                  <button
                    onClick={() => setSyncError(null)}
                    className="text-sm text-muted hover:text-ink px-2 min-h-9"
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
                  <p className="text-sm text-down">
                    Non è stato possibile aprire questa sezione.
                  </p>
                  <BtnGhost type="button" onClick={() => setPage("dashboard")}>
                    Torna al Riepilogo
                  </BtnGhost>
                </div>
              )}
            >
              <Suspense
                fallback={
                  <div
                    role="status"
                    className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted"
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
              <Ricorrenti {...{ data, update, notify, setConfirmDlg }} />
            )}
            {page === "crediti" && (
              <Crediti
                {...{ data, update, notify, setConfirmDlg, user, sendDebtReminderBatch }}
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
                {...{ data, balances, update, notify, setConfirmDlg }}
                txsAll={txs}
                onTransfer={() => setTxModal({ tipo: "trasferimento" })}
              />
            )}
            {page === "viaggi" && (
              <ViaggiPage
                {...{ data, update, notify, setConfirmDlg, catById }}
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
                {...{ txs, catById, monthStats, patrimonio, data }}
              />
            )}
            {page === "obiettivi" && (
              <Obiettivi {...{ data, update, notify, setConfirmDlg }} />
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
                  importJSON,
                  restoreTx,
                  hardDelete,
                  catById,
                  notify,
                  setConfirmDlg,
                  setData,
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

      {menuOpen && (
        <MobileMenu {...navProps} mobile={mobile} gridRef={mobileGridRef} onClose={closeMobileMenu} triggerRef={menuTriggerRef} />
      )}

      <BottomBar {...{ page, setPage, orderedNav, menuTriggerRef }} onOpenMenu={() => setMenuOpen(true)} add={addProps} />

      {/* Toast Notifiche */}
      {toast && (
        <div
          className="fixed top-[max(1.25rem,calc(env(safe-area-inset-top,0px)+0.5rem))] left-1/2 w-max max-w-[calc(100vw-2rem)] z-120 rounded-full border border-edge bg-raised px-4 py-2.5 text-sm text-ink flex items-center gap-2 "
          style={{
            animation: "slideDown .35s cubic-bezier(.22,1,.36,1) both",
          }}
        >
          <span className="w-2 h-2 shrink-0 rounded-full bg-up" />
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
        <p className="text-[15px] text-ink mb-5">{confirmDlg?.msg}</p>
        <div className="modal-actions flex gap-3 justify-end">
          <BtnGhost onClick={() => setConfirmDlg(null)}>Annulla</BtnGhost>
          <BtnPrimary
            autoFocus
            onClick={() => {
              // prima si chiude: onOk può aprire una seconda conferma
              setConfirmDlg(null);
              confirmDlg.onOk();
            }}
          >
            Conferma
          </BtnPrimary>
        </div>
      </Modal>

      {syncConflicts && (
        <SyncConflictDialog
          conflicts={syncConflicts.conflicts}
          data={data}
          onResolve={resolveSyncConflicts}
        />
      )}
    </div>
  );
}
