let userScope = "";

const storageKey = (key) => `C.A.R.O.L._${userScope ? `${userScope}_` : ""}${key}`;

export const storage = {
  setScope(userId = "") {
    userScope = userId ? `user:${userId}` : "";
  },
  async get(key) {
    const v = localStorage.getItem(storageKey(key));
    if (v === null) throw new Error("not found");
    return { key, value: v };
  },
  async getLegacy(key) {
    const v = localStorage.getItem(`C.A.R.O.L._${key}`);
    if (v === null) throw new Error("not found");
    return { key, value: v };
  },
  async set(key, value) { 
    localStorage.setItem(storageKey(key), value);
    return { key, value }; 
  },
  async delete(key) { 
    localStorage.removeItem(storageKey(key));
    return { key, deleted: true }; 
  },
  async list(prefix = "") {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const currentPrefix = `C.A.R.O.L._${userScope ? `${userScope}_` : ""}`;
      if (k.startsWith(currentPrefix + prefix)) keys.push(k.slice(currentPrefix.length));
    }
    return { keys };
  },
};