// Replay archive in IndexedDB (database "wabbelball", store "replays"). The last AUTO_KEEP
// matches are kept automatically; replays marked as favourite stay until they are deleted.
// Without IndexedDB (blocked, private mode) the archive lives in memory until the page closes.
const DB = 'wabbelball', STORE = 'replays';
export const AUTO_KEEP = 12;
export const MAX_FAV = 100;

export class ReplayDB {
  constructor(idb = globalThis.indexedDB) {
    this.idb = idb;
    this.mem = new Map();
    this.persistent = false;
    this.ready = this.open();
  }

  async open() {
    if (!this.idb) return false;
    try {
      this.db = await new Promise((res, rej) => {
        const r = this.idb.open(DB, 1);
        r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('blocked'));
      });
      this.persistent = true;
      return true;
    } catch { this.db = null; return false; }
  }

  tx(mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(STORE, mode), s = t.objectStore(STORE);
      let out;
      const req = fn(s);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('abort'));
    });
  }

  async list() {
    await this.ready;
    let all;
    if (this.db) { try { all = await this.tx('readonly', (s) => s.getAll()); } catch { all = []; } } else all = [...this.mem.values()];
    return (all || []).sort((a, b) => b.date - a.date);
  }

  async get(id) {
    await this.ready;
    if (this.db) { try { return await this.tx('readonly', (s) => s.get(id)); } catch { return null; } }
    return this.mem.get(id) || null;
  }

  // store a replay and remove old automatic ones; returns { ok, pruned }
  async put(rep) {
    await this.ready;
    try {
      if (this.db) await this.tx('readwrite', (s) => s.put(rep)); else this.mem.set(rep.id, rep);
    } catch {
      // quota: drop old automatic replays and try once more
      await this.prune(Math.floor(AUTO_KEEP / 2));
      try { if (this.db) await this.tx('readwrite', (s) => s.put(rep)); } catch { return { ok: false, pruned: true }; }
      return { ok: true, pruned: true };
    }
    const pruned = await this.prune(AUTO_KEEP);
    return { ok: true, pruned };
  }

  async prune(keep) {
    const all = await this.list();
    const auto = all.filter((r) => !r.fav);
    const drop = auto.slice(keep);
    for (const r of drop) await this.delete(r.id);
    return drop.length > 0;
  }

  async delete(id) {
    await this.ready;
    if (this.db) { try { await this.tx('readwrite', (s) => s.delete(id)); } catch { /* gone */ } } else this.mem.delete(id);
  }

  async setFav(id, fav) {
    const r = await this.get(id);
    if (!r) return false;
    if (fav) { const favs = (await this.list()).filter((x) => x.fav).length; if (favs >= MAX_FAV) return false; }
    r.fav = !!fav;
    if (this.db) await this.tx('readwrite', (s) => s.put(r)); else this.mem.set(id, r);
    return true;
  }

  async clear() {
    await this.ready;
    if (this.db) { try { await this.tx('readwrite', (s) => s.clear()); } catch { /* ignore */ } }
    this.mem.clear();
  }

  close() { try { this.db?.close(); } catch { /* closed */ } }
}
