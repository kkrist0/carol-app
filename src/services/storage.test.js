import test from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  constructor() {
    this.values = new Map();
    this.quotaExceeded = false;
  }

  get length() {
    return this.values.size;
  }

  key(index) {
    return [...this.values.keys()][index] ?? null;
  }

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    if (this.quotaExceeded) {
      const error = new Error("The quota has been exceeded.");
      error.name = "QuotaExceededError";
      error.code = 22;
      throw error;
    }
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

function createIndexedDb() {
  const values = new Map();
  const stores = new Set();
  const database = {
    objectStoreNames: { contains: (name) => stores.has(name) },
    createObjectStore: (name) => stores.add(name),
    transaction() {
      const transaction = {};
      const makeRequest = (operation) => {
        const request = {};
        queueMicrotask(() => {
          try {
            request.result = operation();
            request.onsuccess?.();
            queueMicrotask(() => transaction.oncomplete?.());
          } catch (error) {
            request.error = error;
            transaction.error = error;
            request.onerror?.();
            transaction.onabort?.();
          }
        });
        return request;
      };
      transaction.objectStore = () => ({
        get: (key) => makeRequest(() => values.get(key)),
        put: (value, key) => makeRequest(() => {
          values.set(key, value);
          return key;
        }),
        delete: (key) => makeRequest(() => values.delete(key)),
        getAllKeys: () => makeRequest(() => [...values.keys()]),
      });
      return transaction;
    },
  };
  return {
    values,
    indexedDB: {
      open() {
        const request = {};
        queueMicrotask(() => {
          request.result = database;
          request.onupgradeneeded?.();
          queueMicrotask(() => request.onsuccess?.());
        });
        return request;
      },
    },
  };
}

test("stores quota-exceeding values in IndexedDB and keeps them scoped", async (t) => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const localStorage = new MemoryStorage();
  const indexed = createIndexedDb();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: indexed.indexedDB });
  t.after(() => {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
    if (previousIndexedDb) Object.defineProperty(globalThis, "indexedDB", previousIndexedDb);
    else delete globalThis.indexedDB;
  });

  const { storage } = await import("./storage.js?quota-test");
  storage.setScope("pilot");
  localStorage.values.set("C.A.R.O.L._user:pilot_large-record", "old");
  localStorage.quotaExceeded = true;

  await storage.set("large-record", "new");

  assert.equal(localStorage.getItem("C.A.R.O.L._user:pilot_large-record"), null);
  assert.deepEqual(await storage.get("large-record"), { key: "large-record", value: "new" });
  assert.equal(indexed.values.get("C.A.R.O.L._user:pilot_large-record"), "new");

  storage.setScope("another-user");
  await assert.rejects(storage.get("large-record"), /not found/);
});

test("un errore di lettura non passa per un archivio vuoto", async (t) => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const localStorage = new MemoryStorage();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  t.after(() => {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
  });

  const { storage } = await import("./storage.js?read-test");
  assert.equal(await storage.getJson("data"), null);
  localStorage.values.set(storage.fullKey("data"), "{ rovinato");
  await assert.rejects(storage.getJson("data"), SyntaxError);
  localStorage.getItem = () => { throw new Error("accesso negato"); };
  await assert.rejects(storage.getJson("data"), /accesso negato/);
});
