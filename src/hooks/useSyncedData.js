import { useCallback, useEffect, useRef, useState } from "react";
import { BACKUP_PREFIX, DEFAULT_SYNC_CFG, freshData, STORAGE_KEY, SYNC_CFG_KEY } from "../config/constants";
import { repository, syncableState } from "../services/repository";
import { equalAppStates, mergeAppStates, rebaseEdits, resolveAppStateConflicts } from "../services/stateSync";
import { storage } from "../services/storage";
import { normalize } from "../utils/normalize";

/** Lo stato dell'app: caricamento, salvataggio locale con backup, sincronizzazione e conflitti. */
export function useSyncedData({ notify, setSelMonth }) {
  const [data, setData] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState("saved");
  const [syncCfg, setSyncCfg] = useState(DEFAULT_SYNC_CFG);
  const [syncState, setSyncState] = useState("idle"); // idle | pulling | pushing | ok | error
  const [syncError, setSyncError] = useState(null);
  const [pendingPush, setPendingPush] = useState(false);
  const [syncConflicts, setSyncConflicts] = useState(null);
  const needsInitialPush = useRef(false);

  const saveTimer = useRef(null);
  const pushTimer = useRef(null);
  const skipSave = useRef(true);
  const skipPush = useRef(true);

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
        if (r?.value) cfg = { lastSync: JSON.parse(r.value).lastSync || null };
      } catch {
        //ignore the exceptions
      }
      setSyncCfg(cfg);
      repository.resetRemote();

      let d = await repository.loadLocal();
      const hasLocalData = Boolean(d);
      if (!d) {
        d = freshData();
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
          // i dati appena scaricati per aprire l'account, se ci sono: niente secondo download
          const remote = repository.takeFirstPull() ?? await repository.pull();
          if (remote) {
            const saved = hasLocalData ? await repository.loadSyncBase() : null;
            const current = dataRef.current || d;
            const base = saved?.state || null;
            const { state, conflicts } = mergeAppStates(
              base,
              hasLocalData ? syncableState(base ? current : d) : {},
              remote,
            );
            const mergedState = rebaseEdits(d, current, state);
            repository.setRemoteBaseline(remote, repository.remoteRevision);
            const merged = normalize({ ...current, ...mergedState });
            if (conflicts.length) {
              setSyncConflicts({
                state: mergedState,
                conflicts,
                remoteState: remote,
                revision: repository.remoteRevision,
              });
            } else if (!equalAppStates(syncableState(mergedState), remote)) {
              needsInitialPush.current = true;
            }
            setData(merged);
            await repository.saveLocal(merged);
            if (!conflicts.length) await repository.saveSyncBase(remote);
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
            notify("Account inizializzato");
          }
        } catch (e) {
          setSyncState("error");
          setSyncError({
            message: e.message,
            hint: e.hint || "",
            retriable: e.retriable !== false,
          });
          // gli invii successivi partono dall'ultima base: se il cloud è avanti, danno conflitto
          const saved = await repository.loadSyncBase();
          if (saved) repository.setRemoteBaseline(saved.state, saved.revision);
          needsPull.current = e.retriable !== false;
        } finally {
          skipPush.current = true;
        }
      }
    })();
  }, [notify, setSelMonth]);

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
        if (!silent) notify("Account aggiornato");
        return true;
      } catch (e) {
        if (e.code === "SYNC_CONFLICT" && e.remoteState) {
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
    [notify, setSyncError]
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
  }, [data, pushNow, syncConflicts]);

  const pullNow = useCallback(async () => {
    if (!repository.hasRemote) return;
    setSyncState("pulling");
    try {
      const start = dataRef.current;
      const known = repository.lastRemoteData;
      const remote = await repository.pull();
      needsPull.current = false;
      if (!remote) {
        notify("Account vuoto: nessun dato remoto");
        setSyncState("ok");
        return;
      }
      const saved = await repository.loadSyncBase();
      const current = dataRef.current;
      const base = known || saved?.state || null;
      const { state, conflicts } = mergeAppStates(base, syncableState(base ? current : start), remote);
      const mergedState = rebaseEdits(start, current, state);
      repository.setRemoteBaseline(remote, repository.remoteRevision);
      const merged = normalize({ ...current, ...mergedState });
      const differs = !conflicts.length && !equalAppStates(syncableState(merged), remote);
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
        if (!differs) await repository.saveSyncBase(remote);
      }
      setPendingPush(false);
      notify("Dati aggiornati dall’account");
    } catch (e) {
      setSyncState("error");
      setSyncError({
        message: e.message,
        hint: e.hint || "",
        retriable: e.retriable !== false,
      });
      notify("Lettura account non riuscita");
    }
  }, [notify, setSyncError]);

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

  /* ---------- Invio automatico ---------- */
  useEffect(() => {
    if (!data || !loaded || syncConflicts) return;
  if (skipPush.current) {
    skipPush.current = false;
    return;
  }
  if (!repository.hasRemote) return;
  const setupTimer = setTimeout(() => {
    setPendingPush(true);
    clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => pushNow(data, true), 2500);
  }, 0);
  return () => {
    clearTimeout(setupTimer);
    clearTimeout(pushTimer.current);
  };
}, [data, loaded, pushNow, syncConflicts]);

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

  const update = useCallback((fn) =>
    setData((d) => {
      if (!d) return d;
      const copy = typeof structuredClone === "function" 
        ? structuredClone(d) 
        : JSON.parse(JSON.stringify(d));
      return fn(copy);
    }), []);

  return {
    data, setData, update, loaded, saveState, syncCfg, syncState, syncError, setSyncError,
    pendingPush, syncConflicts, pushNow, pullNow, resolveSyncConflicts, writeBackup,
  };
}
