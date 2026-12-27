import { STORAGE_KEY } from '../config/constants';
import { storage } from './storage';
import { supabase } from './supabase';
import { confirmSent, diffAppStates, onceWithin, recordSent, syncableState } from './stateSync';

export const SYNC_BASE_KEY = "__app_sync_base";
// invii di cui non si è ancora avuta conferma
const SYNC_SENT_KEY = "__app_sync_sent";

export class SyncError extends Error {
  constructor(message, { retriable = true, hint = "" } = {}) { super(message); this.name = "SyncError"; this.retriable = retriable; this.hint = hint; }
}

class DataProvider {
  get id() { return "abstract"; }
  async read() { throw new Error("not implemented"); }
  async write() { throw new Error("not implemented"); } // <-- Errore _state risolto
}

class LocalProvider extends DataProvider {
  get id() { return "local"; }
  read() { return storage.getJson(STORAGE_KEY); }
  async write(state) { 
    await storage.set(STORAGE_KEY, JSON.stringify(state)); // <-- window rimosso
    return true; 
  }
}
class SupabaseProvider extends DataProvider {
  constructor(userId) {
    super(); 
    this.userId = userId;
    this.client = supabase;
    this.revision = 0;
    this.lastData = null;
  }
  
  get id() { return "supabase"; }
  
  
  async read() {
    if (!this.userId) throw new SyncError("Accedi per sincronizzare con Supabase.", { retriable: false });
    const { data, error } = await this.client.rpc('load_user_typed_state');
    if (error) throw new SyncError("Errore lettura Supabase", { hint: error.message });
    if (data?.ok === false) {
      const migrationError = new SyncError(
        data.code === "MIGRATION_REVIEW_REQUIRED"
          ? "Migrazione sospesa: alcuni riferimenti ai dati devono essere verificati."
          : "Supabase ha rifiutato il caricamento dei dati.",
        { retriable: false, hint: data.code || "" },
      );
      migrationError.code = data.code;
      migrationError.issues = data.issues || [];
      throw migrationError;
    }
    if (!data?.ok) throw new SyncError("Risposta Supabase non valida.", { retriable: false });
    this.revision = Number(data.revision) || 0;
    this.lastData = data.state || null;
    return this.lastData;
  }

  async write(state) {
    if (!this.userId) throw new SyncError("Accedi per sincronizzare con Supabase.", { retriable: false });
    const { upserts, deletes } = diffAppStates(this.lastData, state);
    if (!Object.keys(upserts).length && !Object.keys(deletes).length && this.lastData) {
      return new Date().toISOString();
    }
    const { data, error } = await this.client.rpc('apply_user_typed_changes', {
      p_upserts: upserts,
      p_deletes: deletes,
      p_expected_revision: this.revision,
    });
    if (error) throw new SyncError("Errore scrittura Supabase", { hint: error.message });
    if (data?.ok === false) {
      if (data.code !== "SYNC_CONFLICT") {
        const migrationError = new SyncError(
          data.code === "MIGRATION_REVIEW_REQUIRED"
            ? "Migrazione sospesa: alcuni riferimenti ai dati devono essere verificati."
            : "Supabase ha rifiutato la scrittura dei dati.",
          { retriable: false, hint: data.code || "" },
        );
        migrationError.code = data.code;
        migrationError.issues = data.issues || [];
        throw migrationError;
      }
      const conflict = new SyncError("I dati cloud sono cambiati su un altro dispositivo.", {
        hint: "Le modifiche locali restano salvate; scegli quale versione mantenere.",
      });
      conflict.code = data.code;
      conflict.remoteState = data.state;
      conflict.revision = Number(data.revision) || 0;
      throw conflict;
    }
    if (!data?.ok) throw new SyncError("Risposta Supabase non valida.", { retriable: false });
    this.revision = Number(data.revision) || this.revision + 1;
    this.lastData = state;
    return data.updatedAt || new Date().toISOString();
  }
}
class FinanceRepository {
  constructor() { this.local = new LocalProvider(); this.remote = null; this.userId = null; this.firstPull = onceWithin(10_000); }
  setAuthenticatedUser(userId) {
    this.userId = userId || null;
    this.firstPull.clear();
    this.resetRemote();
  }
  /** Riparte da zero: senza account non c'è nessun cloud. */
  resetRemote() {
    this.remote = this.userId && supabase ? new SupabaseProvider(this.userId) : null;
  }
  get hasRemote() { return !!this.remote; }
  loadLocal() { return this.local.read(); }
  async loadSyncBase() {
    if (!this.userId) return null;
    try {
      const saved = await storage.get(SYNC_BASE_KEY);
      return saved?.value ? JSON.parse(saved.value) : null;
    } catch {
      return null;
    }
  }
  /** `confirmed`: il server ha appena risposto, quindi le annotazioni degli invii non servono più. */
  async saveSyncBase(state, confirmed = true) {
    if (!this.userId || !this.remote?.userId) return;
    await storage.set(SYNC_BASE_KEY, JSON.stringify({
      state: syncableState(state),
      revision: this.remote.revision,
    }));
    if (confirmed) await storage.delete(SYNC_SENT_KEY).catch(() => {});
  }
  async markSent(state) {
    if (!this.remote.lastData) return;
    try {
      const sent = await storage.getJson(SYNC_SENT_KEY).catch(() => null);
      await storage.set(SYNC_SENT_KEY, JSON.stringify(recordSent(sent, this.remote.lastData, state)));
    } catch {
      // l'invio si fa lo stesso: si perde solo la protezione se la risposta non arriva
    }
  }
  /** La base da usare in un'unione: comprende gli invii arrivati di cui si è persa la risposta. */
  async confirmedBase(base, remote) {
    const sent = await storage.getJson(SYNC_SENT_KEY).catch(() => null);
    return confirmSent(base, sent, remote);
  }
  setRemoteBaseline(state, revision) {
    if (!this.remote?.userId) return;
    this.remote.lastData = state;
    this.remote.revision = Number(revision) || 0;
  }
  /** Un'altra scheda ha inviato: la sua base vale qui solo se i dati sul disco la contengono tutta. */
  adoptBase(baseValue, dataValue) {
    try {
      const saved = JSON.parse(baseValue);
      if (saved.revision <= this.remoteRevision) return;
      if (Object.keys(diffAppStates(saved.state, JSON.parse(dataValue)).deletes).length) return;
      this.setRemoteBaseline(saved.state, saved.revision);
    } catch {
      // base illeggibile: resta quella di prima, al massimo ne esce un conflitto da unire
    }
  }
  get remoteRevision() { return this.remote?.revision || 0; }
  get lastRemoteData() { return this.remote?.lastData || null; }
  async loadLegacyLocal() {
    try {
      const saved = await storage.getLegacy(STORAGE_KEY);
      return saved?.value ? JSON.parse(saved.value) : null;
    } catch {
      return null;
    }
  }
  saveLocal(state) { return this.local.write(state); }
  pull() { if (!this.remote) throw new SyncError("Sincronizzazione non configurata.", { retriable: false }); return this.remote.read(); }
  /** Il download che apre l'account: resta da parte per il primo caricamento. */
  async pullFirst() {
    const remote = this.remote;
    const data = await this.pull();
    if (data && remote === this.remote) this.firstPull.put({ data, revision: remote.revision });
    return data;
  }
  /** Una volta sola e solo se recente: una copia vecchia annullerebbe modifiche più nuove. */
  takeFirstPull() {
    const first = this.firstPull.take();
    if (!first) return null;
    this.setRemoteBaseline(first.data, first.revision);
    return first.data;
  }
  async push(state) {
    if (!this.remote) throw new SyncError("Sincronizzazione non configurata.", { retriable: false });
    if (this.remote.userId) await this.markSent(state);
    const revision = this.remote.revision;
    const result = await this.remote.write(state);
    // un invio senza differenze non parla con il server: non conferma quelli rimasti senza risposta
    if (this.remote.userId) await this.saveSyncBase(state, this.remote.revision !== revision);
    return result;
  }
};
export const repository = new FinanceRepository();
export { syncableState };
