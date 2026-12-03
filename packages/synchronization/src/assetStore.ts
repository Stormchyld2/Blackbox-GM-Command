import { isAssetId, type AssetRef } from "./assets";

export interface StoredAsset extends AssetRef {
  blob: Blob;
}

export interface AssetBackend {
  put(a: StoredAsset): Promise<void>;
  get(id: string): Promise<StoredAsset | undefined>;
  delete(id: string): Promise<void>;
  ids(): Promise<string[]>;
}

export function memoryBackend(): AssetBackend {
  const m = new Map<string, StoredAsset>();
  return {
    async put(a) { m.set(a.id, a); },
    async get(id) { return m.get(id); },
    async delete(id) { m.delete(id); },
    async ids() { return [...m.keys()]; },
  };
}

/** IndexedDB backend, one database per profile. Returns null where IndexedDB does not exist. */
export function idbBackend(dbName: string): AssetBackend | null {
  if (typeof indexedDB === "undefined") return null;
  const STORE = "assets";
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = f(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  };
  return {
    async put(a) { await run("readwrite", (s) => s.put(a)); },
    async get(id) { return (await run("readonly", (s) => s.get(id))) as StoredAsset | undefined; },
    async delete(id) { await run("readwrite", (s) => s.delete(id)); },
    async ids() { return (await run("readonly", (s) => s.getAllKeys())) as string[]; },
  };
}

/**
 * Player-side file store. Writes are verified (id format, size) and failures such as a full disk are thrown
 * to the caller so the page can say so, never dropped. Only the profile that owns the store reads it.
 */
export class AssetStore {
  constructor(private backend: AssetBackend) {}
  async save(ref: AssetRef, blob: Blob): Promise<void> {
    if (!isAssetId(ref.id)) throw new Error("bad asset id");
    if (blob.size !== ref.size) throw new Error("file size does not match the manifest");
    await this.backend.put({ ...ref, blob });
  }
  get(id: string) { return isAssetId(id) ? this.backend.get(id) : Promise.resolve(undefined); }
  ids() { return this.backend.ids(); }
  /** Delete files that are no longer granted. */
  async prune(keep: Iterable<string>): Promise<number> {
    const want = new Set(keep);
    let n = 0;
    for (const id of await this.backend.ids()) if (!want.has(id)) { await this.backend.delete(id); n++; }
    return n;
  }
}
