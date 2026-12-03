/**
 * What the GM shares with players as evidence and contacts (docs/BLACKBOX-OS-EVIDENCE.md and -CONTACTS.md). Evidence is the
 * campaign's revealed handouts; contacts are the NPCs the GM chose to share. The images of a revealed handout are granted to the
 * characters it is shared with as content-hashed files over the companion's asset endpoints. Everything is built here, on the
 * GM host, from allow-lists in @blackbox/engines: a player device never receives anything it was not granted.
 */
import { maps } from "./maps.svelte";
import { mailImageIds } from "./mail.svelte";
import { sha256Hex, isAssetType, MAX_ASSET_BYTES } from "@blackbox/synchronization";
import type { SharedAsset } from "@blackbox/engines";
import { campaign } from "./campaign.svelte";
import { imageBlob, imageIds } from "./handoutImages";

export interface Prepared { ref: SharedAsset; base64: string }
/** Local image id plus its size, so a replaced image is read again and an unchanged one is not. */
const cache = new Map<string, Prepared | null>();

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",", 2)[1] ?? "");
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/** Every image of every revealed handout and revealed map, and every picture attached to a message (a recipient is granted only their own). */
export const revealedImageIds = (): string[] => [...new Set([...campaign.value.handouts.filter((h) => h.revealed === true).flatMap((h) => imageIds(h.images)), ...maps.list.filter((m) => m.revealed && m.imageId).map((m) => m.imageId), ...mailImageIds()])];

/** Reads, hashes and encodes the images that can be sent. Images that are gone, too large or not a plain raster are left out. */
export async function prepareImages(localIds: string[]): Promise<Map<string, Prepared>> {
  const out = new Map<string, Prepared>();
  for (const id of localIds) {
    const blob = await imageBlob(id).catch(() => null);
    if (!blob) { cache.delete(id); continue; }
    const key = `${id}:${blob.size}:${blob.type}`;
    let p = cache.get(key);
    if (p === undefined) {
      p = null;
      if (isAssetType(blob.type) && blob.size > 0 && blob.size <= MAX_ASSET_BYTES) {
        try {
          const bytes = new Uint8Array(await toArrayBuffer(blob));
          p = { ref: { id: await sha256Hex(bytes), mime: blob.type, size: bytes.byteLength }, base64: await toBase64(blob) };
        } catch { p = null; }
      }
      cache.set(key, p);
    }
    if (p) out.set(id, p);
  }
  return out;
}
const toArrayBuffer = (blob: Blob) => new Promise<ArrayBuffer>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result as ArrayBuffer);
  r.onerror = () => reject(r.error);
  r.readAsArrayBuffer(blob);
});
