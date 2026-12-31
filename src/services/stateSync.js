import { SNAPSHOT_AUTO } from "../config/constants.js";

export const APP_DATA_KEYS = [
  "transactions",
  "accounts",
  "categories",
  "budgets",
  "goals",
  "recurringPayments",
  "credits",
  "trips",
  "wishlist",
  "jobs",
  "payslips",
  "tfrEntries",
  "assets",
  "trades",
  "portfolioSnapshots",
  "quotes",
  "contacts",
  "settings",
];

const MAP_KEYS = new Set(["budgets", "quotes", "settings"]);

// il database riscrive gli orari a modo suo: "…00.120Z" torna "…00.12+00:00"
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/;

// record che l'app riscrive da sé: cambiati da entrambe le parti si decidono senza chiedere
const AUTOMATIC = {
  // vince la quotazione più recente, lo storico si unisce giorno per giorno
  quotes: (local, remote) => {
    const eta = (quote) => Date.parse(quote.ts) || 0;
    const [vecchia, nuova] = eta(local) > eta(remote) ? [remote, local] : [local, remote];
    const giorni = new Map([...(vecchia.storico || []), ...(nuova.storico || [])].map((p) => [p.data, p]));
    const storico = [...giorni.values()].sort((a, b) => String(a.data).localeCompare(String(b.data))).slice(-400);
    return { ...vecchia, ...nuova, storico };
  },
  // un valore scritto a mano batte quello automatico; due scritti a mano si chiedono
  portfolioSnapshots: (local, remote) => {
    if (remote.note === SNAPSHOT_AUTO) return local.note === SNAPSHOT_AUTO ? remote : local;
    return local.note === SNAPSHOT_AUTO ? remote : undefined;
  },
};

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    // i desideri nati prima dei tipi sono luoghi: normalize lo aggiunge, e non è una modifica dell'utente
    if (value.tipo === "luogo") value = { ...value, tipo: null };
    // campo assente, null e "" sono uguali: il database restituisce null per i campi vuoti.
    // Lo storico dei promemoria lo scrive il server (reminder_logs): non è mai una modifica di qui
    return `{${Object.keys(value).filter((key) => value[key] != null && value[key] !== "" && key !== "remindersSent").sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  if (typeof value === "string" && ISO_TIME.test(value)) return JSON.stringify(new Date(value));
  return JSON.stringify(value);
}

export function recordKey(collection, value, index) {
  if (typeof value !== "object" || value === null) return String(value);
  if (value.id != null) return String(value.id);
  if (collection === "portfolioSnapshots") return String(value.mese || `missing:${index}`);
  return `missing:${index}`;
}

function entriesFor(collection, value) {
  if (MAP_KEYS.has(collection)) {
    return Object.entries(value && typeof value === "object" ? value : {});
  }
  if (!Array.isArray(value)) return [];
  return value.map((record, index) => [recordKey(collection, record, index), record]);
}

function sameValue(left, right) {
  return stableStringify(left) === stableStringify(right);
}

function hasCloudData(state) {
  return APP_DATA_KEYS.some((key) => {
    const value = state?.[key];
    return Array.isArray(value)
      ? value.length > 0
      : value && typeof value === "object" && Object.keys(value).length > 0;
  });
}

function mergeCollection(collection, base, local, remote, conflicts) {
  const baseEntries = new Map(entriesFor(collection, base));
  const localEntries = new Map(entriesFor(collection, local));
  const remoteEntries = new Map(entriesFor(collection, remote));
  const orderedKeys = [...remoteEntries.keys(), ...Array.from(localEntries.keys()).filter((key) => !remoteEntries.has(key))];
  const mergedEntries = [];

  for (const key of orderedKeys) {
    const baseValue = baseEntries.get(key);
    const localValue = localEntries.get(key);
    const remoteValue = remoteEntries.get(key);
    const hadBase = baseEntries.has(key);
    const hasLocal = localEntries.has(key);
    const hasRemote = remoteEntries.has(key);
    const localChanged = hadBase ? hasLocal !== (baseValue !== undefined) || !sameValue(localValue, baseValue) : hasLocal;
    const remoteChanged = hadBase ? hasRemote !== (baseValue !== undefined) || !sameValue(remoteValue, baseValue) : hasRemote;

    if (localChanged && remoteChanged && (hasLocal !== hasRemote || !sameValue(localValue, remoteValue))) {
      const deciso = hasLocal && hasRemote && AUTOMATIC[collection]?.(localValue, remoteValue);
      if (deciso) mergedEntries.push([key, deciso]);
      // una quotazione sparisce solo con il suo strumento: a quella orfana pensa normalize
      else if (collection === "quotes") mergedEntries.push([key, hasLocal ? localValue : remoteValue]);
      else {
        conflicts.push({ collection, id: key, local: localValue, remote: remoteValue });
        if (hasLocal) mergedEntries.push([key, localValue]);
      }
    } else if (localChanged) {
      // vale anche per le eliminazioni: senza copia locale il record non torna
      if (hasLocal) mergedEntries.push([key, localValue]);
    } else if (hasRemote) {
      mergedEntries.push([key, remoteValue]);
    }
  }

  if (MAP_KEYS.has(collection)) return Object.fromEntries(mergedEntries);
  return mergedEntries.map(([key, value]) => {
    const storico = remoteEntries.get(key)?.remindersSent;
    return storico ? { ...value, remindersSent: storico } : value;
  });
}

export function mergeAppStates(base, local, remote) {
  if (!base && hasCloudData(remote)) {
    return { state: { ...remote }, conflicts: [] };
  }

  const merged = { ...(remote || {}) };
  const conflicts = [];

  for (const key of APP_DATA_KEYS) {
    const localValue = local?.[key];
    const remoteValue = remote?.[key];
    const baseValue = base?.[key];

    if (Array.isArray(localValue) || Array.isArray(remoteValue) || MAP_KEYS.has(key)) {
      const localPresent = localValue !== undefined;
      const remotePresent = remoteValue !== undefined;
      if (!localPresent && !remotePresent) continue;
      merged[key] = mergeCollection(key, baseValue, localValue, remoteValue, conflicts);
      continue;
    }

    if (localValue === undefined) continue;
    if (remoteValue === undefined || sameValue(localValue, remoteValue)) {
      merged[key] = localValue;
      continue;
    }

    const localChanged = base ? !sameValue(localValue, baseValue) : true;
    const remoteChanged = base ? !sameValue(remoteValue, baseValue) : true;
    if (localChanged && remoteChanged) {
      conflicts.push({ collection: key, id: key, local: localValue, remote: remoteValue });
    } else if (localChanged) {
      merged[key] = localValue;
    }
  }

  return { state: merged, conflicts };
}

/** Riporta su `merged` le modifiche fatte mentre la sincronizzazione era in corso (start -> current). */
export function rebaseEdits(start, current, merged) {
  if (current === start) return merged;
  return mergeAppStates(syncableState(start), syncableState(current), merged).state;
}

export function resolveAppStateConflicts(state, conflicts, choices) {
  const resolved = typeof structuredClone === "function"
    ? structuredClone(state)
    : JSON.parse(JSON.stringify(state));
  for (const conflict of conflicts) {
    const value = choices[`${conflict.collection}:${conflict.id}`] === "local"
      ? conflict.local
      : conflict.remote;
    if (MAP_KEYS.has(conflict.collection)) {
      const collection = { ...(resolved[conflict.collection] || {}) };
      if (value === undefined) delete collection[conflict.id];
      else collection[conflict.id] = value;
      resolved[conflict.collection] = collection;
      continue;
    }
    if (!Array.isArray(resolved[conflict.collection])) resolved[conflict.collection] = [];
    const records = resolved[conflict.collection];
    const index = records.findIndex((record, position) => recordKey(conflict.collection, record, position) === conflict.id);
    const scelto = value === undefined ? [] : [value];
    if (index >= 0) records.splice(index, 1, ...scelto);
    else records.push(...scelto);
  }
  return resolved;
}

export function syncableState(data) {
  return Object.fromEntries(APP_DATA_KEYS
    .filter((key) => data?.[key] !== undefined)
    .map((key) => [key, data[key]]));
}

export function equalAppStates(left, right) {
  return sameValue(left, right);
}

// lo storico dei promemoria non conta come modifica, ma un'altra scheda deve riceverlo lo stesso
const storico = (state) => JSON.stringify((state?.credits || []).map((c) => (c.remindersSent || []).map((r) => r.id)));

/** Un'altra scheda ha qualcosa che questa non ha? */
export function sameTabState(left, right) {
  return sameValue(syncableState(left), syncableState(right)) && storico(left) === storico(right);
}

export function diffAppStates(base, next) {
  const upserts = {};
  const deletes = {};

  for (const collection of APP_DATA_KEYS) {
    const before = new Map(entriesFor(collection, base?.[collection]));
    const after = new Map(entriesFor(collection, next?.[collection]));
    const changed = [...after].filter(([key, value]) => (
      !before.has(key) || !sameValue(before.get(key), value)
    ));
    const removed = [...before.keys()].filter((key) => !after.has(key));

    if (changed.length) {
      upserts[collection] = MAP_KEYS.has(collection)
        ? Object.fromEntries(changed)
        : changed.map(([, value]) => value);
    }
    if (removed.length) deletes[collection] = removed;
  }

  return { upserts, deletes };
}

/**
 * Annota ciò che sta per essere spedito: per ogni record le versioni provate (`null` = eliminato).
 * Serve se la risposta si perde: senza, la base resta indietro e le eliminazioni successive tornano.
 */
export function recordSent(sent, base, next) {
  const { upserts, deletes } = diffAppStates(base, next);
  const result = { ...sent };
  for (const collection of APP_DATA_KEYS) {
    const versions = [
      ...entriesFor(collection, upserts[collection]).map(([key, value]) => [key, stableStringify(value)]),
      ...(deletes[collection] || []).map((key) => [key, null]),
    ];
    if (!versions.length) continue;
    const records = { ...result[collection] };
    for (const [key, version] of versions) records[key] = [...new Set([...(records[key] || []), version])];
    result[collection] = records;
  }
  return result;
}

/** La base più ciò che il cloud ha identico a una versione spedita: era un invio nostro, arrivato. */
export function confirmSent(base, sent, remote) {
  if (!base || !sent) return base;
  const result = { ...base };
  for (const [collection, records] of Object.entries(sent)) {
    const entries = new Map(entriesFor(collection, base[collection]));
    const there = new Map(entriesFor(collection, remote?.[collection]));
    for (const [key, versions] of Object.entries(records)) {
      if (!versions.includes(there.has(key) ? stableStringify(there.get(key)) : null)) continue;
      if (there.has(key)) entries.set(key, there.get(key));
      else entries.delete(key);
    }
    result[collection] = MAP_KEYS.has(collection) ? Object.fromEntries(entries) : [...entries.values()];
  }
  return result;
}

/** Un valore che si riprende una volta sola e solo entro `maxAge` millisecondi. */
export function onceWithin(maxAge, now = Date.now) {
  let held = null;
  return {
    put(value) { held = { value, at: now() }; },
    take() {
      const found = held;
      held = null;
      return found && now() - found.at <= maxAge ? found.value : null;
    },
    clear() { held = null; },
  };
}
