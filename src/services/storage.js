let userScope = "";
const DATABASE_NAME = "carol-local-storage";
const DATABASE_VERSION = 1;
const STORE_NAME = "values";
let databasePromise;

const storageKey = (key) => `C.A.R.O.L._${userScope ? `${userScope}_` : ""}${key}`;

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error || new Error("Impossibile aprire IndexedDB."));
      request.onblocked = () => reject(new Error("Apertura IndexedDB bloccata."));
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

async function idbRequest(mode, action) {
  const database = await openDatabase();
  if (!database) return undefined;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error("Errore IndexedDB."));
    transaction.onabort = () => reject(transaction.error || new Error("Operazione IndexedDB annullata."));
    const request = action(transaction.objectStore(STORE_NAME));
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => reject(request.error || new Error("Errore richiesta IndexedDB."));
  });
}

function isQuotaExceeded(error) {
  return error?.name === "QuotaExceededError" || error?.code === 22 || error?.code === 1014;
}

export const storage = {
  setScope(userId = "") {
    userScope = userId ? `user:${userId}` : "";
  },
  async get(key) {
    const fullKey = storageKey(key);
    const localValue = localStorage.getItem(fullKey);
    if (localValue !== null) return { key, value: localValue };
    const indexedValue = await idbRequest("readonly", (store) => store.get(fullKey));
    if (indexedValue === undefined) throw new Error("not found");
    return { key, value: indexedValue };
  },
  async getLegacy(key) {
    const fullKey = `C.A.R.O.L._${key}`;
    const localValue = localStorage.getItem(fullKey);
    if (localValue !== null) return { key, value: localValue };
    const indexedValue = await idbRequest("readonly", (store) => store.get(fullKey));
    if (indexedValue === undefined) throw new Error("not found");
    return { key, value: indexedValue };
  },
  async set(key, value) {
    const fullKey = storageKey(key);
    try {
      localStorage.setItem(fullKey, value);
    } catch (error) {
      if (!isQuotaExceeded(error)) throw error;
      const indexedKey = await idbRequest("readwrite", (store) => store.put(value, fullKey));
      if (indexedKey === undefined) throw error;
      localStorage.removeItem(fullKey);
    }
    return { key, value };
  },
  async delete(key) {
    const fullKey = storageKey(key);
    await idbRequest("readwrite", (store) => store.delete(fullKey));
    localStorage.removeItem(fullKey);
    return { key, deleted: true };
  },
  async list(prefix = "") {
    const keys = [];
    const fullPrefix = `C.A.R.O.L._${userScope ? `${userScope}_` : ""}`;
    const includeKey = (key) => (
      typeof key === "string"
      && key.startsWith(fullPrefix)
      && (userScope || !key.startsWith("C.A.R.O.L._user:"))
    );
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (includeKey(k)) keys.push(k.slice(fullPrefix.length));
    }
    const indexedKeys = await idbRequest("readonly", (store) => store.getAllKeys());
    for (const key of indexedKeys || []) {
      if (includeKey(key)) keys.push(key.slice(fullPrefix.length));
    }
    return { keys: [...new Set(keys)].filter((key) => key.startsWith(prefix)) };
  },
};