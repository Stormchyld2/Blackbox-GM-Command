import { isAssetId, sha256Hex, type AssetRef } from "@blackbox/synchronization";
import type { SharedEvidence } from "@blackbox/engines";
import type { BlobStore } from "./blobs";

/** Where a shared file is kept on this phone. The id is the file's SHA-256, so the same file is stored once. */
export const assetKey = (id: string) => "asset:" + id;

type Get = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; blob?(): Promise<Blob> }>;

/**
 * Downloads the files GM Command granted that this phone does not hold yet (changed files only). Each file is checked against its
 * announced size and hash before it is stored, so a damaged or swapped file is dropped and tried again next time. Returns how many
 * granted files are still missing, so the screen can say so honestly. Offline simply leaves them for the next sync.
 */
export async function downloadAssets(get: Get | null, base: string, token: string, evidence: SharedEvidence[], blobs: BlobStore): Promise<number> {
  const wanted = new Map<string, AssetRef>();
  for (const e of evidence) for (const a of e.assets) if (isAssetId(a.id)) wanted.set(a.id, a);
  let missing = 0;
  for (const a of wanted.values()) {
    try { if (await blobs.get(assetKey(a.id))) continue; } catch { /* treat as not held */ }
    if (!get) { missing++; continue; }
    try {
      const res = await get(base.replace(/\/+$/, "") + "/api/asset/" + a.id, { headers: { Authorization: "Bearer " + token } });
      const blob = res.ok && res.blob ? await res.blob() : null;
      if (!blob || blob.size !== a.size) { missing++; continue; }
      if (typeof crypto !== "undefined" && crypto.subtle) {
        const bytes = await new Promise<ArrayBuffer>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result as ArrayBuffer); r.onerror = () => bad(r.error); r.readAsArrayBuffer(blob); });
        if ((await sha256Hex(bytes)) !== a.id) { missing++; continue; }
      }
      await blobs.put(assetKey(a.id), blob.type === a.mime ? blob : new Blob([blob], { type: a.mime }));
    } catch { missing++; }
  }
  return missing;
}
