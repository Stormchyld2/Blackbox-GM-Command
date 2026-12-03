/**
 * Where Blackbox OS keeps files the player adds (photos, documents). localStorage is far too small for them, so they go in
 * IndexedDB; the records that describe them stay in the ordinary store. Both stores fail loudly (a rejected promise) so a
 * full disk is reported to the player instead of looking like a saved file.
 */
export interface BlobStore {
  put(id: string, blob: Blob): Promise<void>;
  get(id: string): Promise<Blob | undefined>;
  delete(id: string): Promise<void>;
}

export function memoryBlobs(): BlobStore & { size(): number } {
  const m = new Map<string, Blob>();
  return {
    put: async (id, b) => void m.set(id, b),
    get: async (id) => m.get(id),
    delete: async (id) => void m.delete(id),
    size: () => m.size,
  };
}

const DB = "blackbox-os-files";
const OBJ = "blobs";

/** IndexedDB where it exists; memory (lost on restart) where it does not, which the caller can detect with `persistent`. */
export function idbBlobs(): BlobStore & { persistent: boolean } {
  if (typeof indexedDB === "undefined") return Object.assign(memoryBlobs(), { persistent: false });
  let opened: Promise<IDBDatabase> | undefined;
  const open = () => (opened ??= new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(OBJ);
    r.onsuccess = () => res(r.result);
    r.onerror = () => { opened = undefined; rej(r.error ?? new Error("IndexedDB unavailable")); };
  }));
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((res, rej) => {
      const tx = db.transaction(OBJ, mode);
      const req = f(tx.objectStore(OBJ));
      tx.oncomplete = () => res(req.result);
      tx.onerror = () => rej(tx.error ?? new Error("Could not save the file"));
      tx.onabort = () => rej(tx.error ?? new Error("Could not save the file"));
    });
  };
  return {
    persistent: true,
    put: async (id, blob) => void (await run("readwrite", (s) => s.put(blob, id))),
    get: async (id) => (await run("readonly", (s) => s.get(id))) as Blob | undefined,
    delete: async (id) => void (await run("readwrite", (s) => s.delete(id))),
  };
}
