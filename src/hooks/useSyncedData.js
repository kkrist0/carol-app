import { useCallback, useEffect, useRef, useState } from "react";
import { BACKUP_PREFIX, DEFAULT_SYNC_CFG, freshData, STORAGE_KEY, SYNC_CFG_KEY } from "../config/constants";
import { repository, SYNC_BASE_KEY, syncableState } from "../services/repository";
import { equalAppStates, mergeAppStates, rebaseEdits, resolveAppStateConflicts } from "../services/stateSync";
import { storage } from "../services/storage";
import { normalize } from "../utils/normalize";

/** Lo stato dell'app: caricamento, salvataggio locale con backup, sincronizzazione e conflitti. */
export function useSyncedData({ notify }) {
  const [loadError, setLoadError] = useState("");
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
  // il contenuto che questa scheda sa essere salvato nel browser
  const savedRef = useRef(null);
  const flushSave = useRef(null);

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

      let d;
      try {
        d = await repository.loadLocal();
      } catch (e) {
        // senza i dati locali non si scrive nulla: un archivio vuoto li sostituirebbe
        setLoadError(e.message || "Lettura non riuscita");
        return;
      }
      const hasLocalData = Boolean(d);
      if (!d) {
        d = freshData();
        await repository.saveLocal(d);
      }
      d = normalize(d);
      savedRef.current = d;
      setData(d);
      setTimeout(() => setLoaded(true), 150);

      if (repository.hasRemote) {
        setSyncState("pulling");
        try {
          // i dati appena scaricati per aprire l'account, se ci sono: niente secondo download
          const remote = repository.takeFirstPull() ?? await repository.pull();
          if (remote) {
            const saved = hasLocalData ? await repository.loadSyncBase() : null;
            const base = await repository.confirmedBase(saved?.state || null, remote);
            const current = dataRef.current || d;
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
            } else if (!equalAppStates(syncableState(merged), remote)) {
              needsInitialPush.current = true;
            }
            skipPush.current = true;
            setData(merged);
            await repository.saveLocal(merged);
            savedRef.current = merged;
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
        }
      }
    })();
  }, [notify]);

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
          const baseState = await repository.confirmedBase(
            repository.lastRemoteData ?? (await repository.loadSyncBase())?.state,
            e.remoteState,
          );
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
          savedRef.current = merged;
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
        if (!silent) notify("Sincronizzazione non riuscita", { error: true });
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
      const base = await repository.confirmedBase(known || saved?.state || null, remote);
      const current = dataRef.current;
      const { state, conflicts } = mergeAppStates(base, syncableState(base ? current : start), remote);
      const mergedState = rebaseEdits(start, current, state);
      repository.setRemoteBaseline(remote, repository.remoteRevision);
      const merged = normalize({ ...current, ...mergedState });
      const differs = !conflicts.length && !equalAppStates(syncableState(merged), remote);
      if (differs) needsInitialPush.current = true;
      skipPush.current = true;
      setData(merged);
      await repository.saveLocal(merged);
      savedRef.current = merged;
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
      notify("Lettura account non riuscita", { error: true });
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
    const save = async () => {
      clearTimeout(saveTimer.current);
      flushSave.current = null;
      try {
        // il contatore vive in un ref: non torna mai nello stato
        saveCount.current = (saveCount.current ?? data.saveCount ?? 0) + 1;
        const next = {
          ...data,
          saveCount: saveCount.current,
          savedAt: new Date().toISOString(),
        };
        await storage?.set(STORAGE_KEY, JSON.stringify(next));
        savedRef.current = data;
        if (next.saveCount % 8 === 0) await writeBackup(next);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    };
    flushSave.current = save;
    saveTimer.current = setTimeout(save, 600);
    return () => {
      clearTimeout(saveTimer.current);
      flushSave.current = null;
    };
  }, [data, writeBackup]);

  // chiudendo o ricaricando entro i 600 ms la modifica si perderebbe
  useEffect(() => {
    const flush = () => flushSave.current?.();
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  /* ---------- Altre schede dello stesso browser ---------- */
  useEffect(() => {
    // shortcut: con i dati in IndexedDB (quota piena) non arriva nessun evento; servirebbe un BroadcastChannel
    const onStorage = (event) => {
      if (!event.newValue) return;
      if (event.key === storage.fullKey(SYNC_BASE_KEY)) {
        repository.adoptBase(event.newValue, storage.peek(STORAGE_KEY));
        return;
      }
      const current = dataRef.current;
      if (event.key !== storage.fullKey(STORAGE_KEY) || !current || syncConflicts) return;
      let incoming;
      try {
        incoming = normalize(JSON.parse(event.newValue));
      } catch {
        return;
      }
      const saved = savedRef.current || current;
      savedRef.current = incoming;
      if (equalAppStates(syncableState(current), syncableState(incoming))) return;
      // le modifiche non ancora salvate di questa scheda restano; senza, non c'è nulla da riscrivere
      if (equalAppStates(syncableState(current), syncableState(saved))) skipSave.current = true;
      const next = normalize({ ...current, ...rebaseEdits(saved, current, incoming) });
      dataRef.current = next;
      setData(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [syncConflicts]);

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
    loadError, data, setData, update, saveState, syncCfg, syncState, syncError, setSyncError,
    pendingPush, syncConflicts, pushNow, pullNow, resolveSyncConflicts, writeBackup,
  };
}
