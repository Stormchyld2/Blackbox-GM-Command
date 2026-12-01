/**
 * Handout images, kept on this device. Images are too big for the campaign's
 * local-storage record, so each one is stored as a blob in the browser's
 * IndexedDB (an in-memory copy where that is unavailable) and a handout lists
 * the ids of its images. Exporting a campaign embeds the images it uses, and
 * importing restores them, so a campaign file is still the whole campaign.
 * Only plain raster formats are accepted: no SVG, which can carry script.
 */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES_PER_HANDOUT = 12;

export interface StoredImage {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
}
export interface ExportedImage {
  name: string;
  type: string;
  /** Base64 of the image bytes. */
  data: string;
}
interface Backend {
  put(img: StoredImage): Promise<void>;
  get(id: string): Promise<StoredImage | undefined>;
  delete(id: string): Promise<void>;
}

const memory = new Map<string, StoredImage>();
const memoryBackend: Backend = {
  async put(img) { memory.set(img.id, img); },
  async get(id) { return memory.get(id); },
  async delete(id) { memory.delete(id); },
};

const DB = "blackbox-gm-command-images";
const STORE = "images";
function idbBackend(): Backend | null {
  if (typeof indexedDB === "undefined") return null;
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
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
    async put(img) { await run("readwrite", (s) => s.put(img)); },
    async get(id) { return (await run("readonly", (s) => s.get(id))) as StoredImage | undefined; },
    async delete(id) { await run("readwrite", (s) => s.delete(id)); },
  };
}
const backend: Backend = idbBackend() ?? memoryBackend;
/** Fall back to memory if the browser refuses IndexedDB (a private window, blocked site data). */
async function safe<T>(f: (b: Backend) => Promise<T>): Promise<T> {
  try {
    return await f(backend);
  } catch {
    return f(memoryBackend);
  }
}

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).replace(/[^a-z0-9-]/gi, "");

/** The ids a handout lists, in order. */
export const imageIds = (field: unknown): string[] => (typeof field === "string" ? field.split(",").map((s) => s.trim()).filter(Boolean) : []);
export const joinIds = (ids: string[]) => ids.join(",");

/** Check a file before storing it. Returns a readable reason, or null when fine. */
export function imageProblem(file: { type: string; size: number; name: string }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return `${file.name || "That file"} is not a PNG, JPEG, WebP or GIF image.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name || "That image"} is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`;
  if (file.size === 0) return `${file.name || "That image"} is empty.`;
  return null;
}

export async function addImage(file: File): Promise<{ id: string } | { error: string }> {
  const error = imageProblem(file);
  if (error) return { error };
  const id = newId();
  await safe((b) => b.put({ id, name: file.name, type: file.type, size: file.size, blob: file }));
  return { id };
}
/** The stored image itself, for casting. Null when it is gone. */
export async function imageBlob(id: string): Promise<Blob | null> {
  return (await safe((b) => b.get(id)))?.blob ?? null;
}
/** Same checks as addImage, for an image that is shown but not stored. */
export const addImageBlobProblem = imageProblem;
export async function imageInfo(id: string): Promise<{ name: string; type: string; size: number } | null> {
  const img = await safe((b) => b.get(id));
  return img ? { name: img.name, type: img.type, size: img.size } : null;
}
export async function removeImage(id: string): Promise<void> {
  const url = urls.get(id);
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
  urls.delete(id);
  await safe((b) => b.delete(id));
}

const urls = new Map<string, string>();
const readDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
/** A URL an <img> can show, or null when the image is gone. */
export async function imageUrl(id: string): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const img = await safe((b) => b.get(id));
  if (!img) return null;
  const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(img.blob) : await readDataUrl(img.blob);
  urls.set(id, url);
  return url;
}

/** Embed the given images in a campaign export. Missing ones are left out. */
export async function exportImages(ids: string[]): Promise<Record<string, ExportedImage>> {
  const out: Record<string, ExportedImage> = {};
  for (const id of new Set(ids)) {
    const img = await safe((b) => b.get(id));
    if (!img) continue;
    out[id] = { name: img.name, type: img.type, data: (await readDataUrl(img.blob)).replace(/^data:[^,]*,/, "") };
  }
  return out;
}

/** Restore images from a campaign file, keeping their ids. Anything invalid is skipped. Returns how many were stored. */
export async function importImages(raw: unknown): Promise<number> {
  if (!raw || typeof raw !== "object") return 0;
  let n = 0;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    if (!/^[a-z0-9-]{1,64}$/i.test(id) || typeof x.type !== "string" || typeof x.data !== "string" || !IMAGE_TYPES.includes(x.type)) continue;
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(x.data), (c) => c.charCodeAt(0));
    } catch {
      continue;
    }
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) continue;
    const name = typeof x.name === "string" ? x.name : "image";
    await safe((b) => b.put({ id, name, type: x.type as string, size: bytes.length, blob: new Blob([bytes as BlobPart], { type: x.type as string }) }));
    urls.delete(id);
    n++;
  }
  return n;
}
