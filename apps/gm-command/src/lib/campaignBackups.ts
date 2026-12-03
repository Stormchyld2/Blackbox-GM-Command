import { campaign, parseCampaignFile, BACKUPS_KEPT } from "./campaign.svelte";
import { maps } from "./maps.svelte";
import { mailImageIds } from "./mail.svelte";
import { exportImages, importImages } from "./handoutImages";
import { settings } from "./settings.svelte";

export interface FullBackup { at: number; name: string; text: string; }
const MAX_BYTES = 256 * 1024 * 1024;
const DB = "blackbox-gm-command-backups";
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("Backup storage unavailable.")); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("backups", { keyPath: "at" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Backup database is blocked."));
  });
}
async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("backups", mode);
      const req = action(tx.objectStore("backups"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error ?? new Error("Backup transaction aborted."));
      tx.onerror = () => reject(tx.error ?? new Error("Backup transaction failed."));
    });
  } finally { db.close(); }
}
export async function fullBackups(): Promise<FullBackup[]> {
  return (await transaction("readonly", s => s.getAll()) as FullBackup[]).sort((a,b)=>b.at-a.at);
}
export async function captureCampaign(): Promise<string> {
  const ids = [...new Set([...campaign.handoutImageIds(), ...maps.imageIds(), ...mailImageIds()])];
  const imageData = await exportImages(ids);
  if (ids.some(id => !Object.hasOwn(imageData, id))) throw new Error("A referenced image is missing. Complete backup cannot be made.");
  return maps.embed(campaign.toJson(imageData));
}
export async function backupCampaign(): Promise<FullBackup> {
  const name = campaign.value.name || "Unnamed campaign";
  const text = await captureCampaign();
  if (new Blob([text]).size > MAX_BYTES) throw new Error("Campaign exceeds backup size limit.");
  const list = await fullBackups();
  const at = Math.max(Date.now(), (list[0]?.at ?? 0) + 1);
  const entry = { at, name, text };
  await transaction("readwrite", s => s.add(entry));
  const saved = await transaction("readonly", s => s.get(at)) as FullBackup | undefined;
  if (saved?.text !== text) throw new Error("Backup verification failed.");
  let bytes = new Blob([text]).size;
  for (const [index, old] of list.entries()) {
    bytes += new Blob([old.text]).size;
    if (index >= BACKUPS_KEPT - 1 || bytes > MAX_BYTES) await transaction("readwrite", s => s.delete(old.at));
  }
  return entry;
}
/** A verified full backup precedes any mutation. If a later write fails, keep the recovery file. */
export async function replaceCampaignFile(text: string): Promise<{ restored: number; mapCount: number }> {
  const { campaign: next, images } = parseCampaignFile(text);
  if (!campaign.checkExternalChange()) throw new Error(campaign.persistenceError);
  const recovery = await backupCampaign();
  if (!campaign.checkExternalChange()) throw new Error(campaign.persistenceError);
  try {
    const restored = await importImages(images);
    campaign.replace(next);
    const mapCount = maps.importFrom(text);
    settings.update({ era: next.era });
    return { restored, mapCount };
  } catch (error) {
    try {
      const previous = parseCampaignFile(recovery.text);
      await importImages(previous.images);
      campaign.replace(previous.campaign);
      maps.importFrom(recovery.text);
      settings.update({ era: previous.campaign.era });
    } catch {
      throw new Error("Replacement failed and automatic recovery could not finish. The complete backup is retained in Settings.");
    }
    throw error;
  }
}
