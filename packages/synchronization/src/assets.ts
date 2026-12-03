/** A file granted to a character. The id is the lowercase hex SHA-256 of its bytes. */
export interface AssetRef {
  id: string;
  mime: string;
  size: number;
}

/** Plain raster images and PDF only. Nothing that can carry script (no SVG, no HTML). */
export const ASSET_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"] as const;
export const MAX_ASSET_BYTES = 8 * 1024 * 1024;

export const isAssetId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
export const isAssetType = (s: unknown): boolean => typeof s === "string" && (ASSET_TYPES as readonly string[]).includes(s);

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Keep only well-formed manifest entries. A malformed manifest never throws. */
export function assetRefs(manifest: unknown): AssetRef[] {
  if (!Array.isArray(manifest)) return [];
  const out: AssetRef[] = [];
  for (const m of manifest) {
    const r = m as Partial<AssetRef> | null;
    if (r && isAssetId(r.id) && isAssetType(r.mime) && Number.isInteger(r.size) && r.size! > 0 && r.size! <= MAX_ASSET_BYTES) {
      out.push({ id: r.id, mime: r.mime!, size: r.size! });
    }
  }
  return out;
}

/** What still has to be downloaded: refs the device does not hold yet (changed-only transfer). */
export function missingAssets(refs: AssetRef[], held: Iterable<string>): AssetRef[] {
  const have = new Set(held);
  return refs.filter((r) => !have.has(r.id));
}

/** Held ids no longer granted: safe to delete from the device to free space. */
export function staleAssetIds(refs: AssetRef[], held: Iterable<string>): string[] {
  const want = new Set(refs.map((r) => r.id));
  return [...held].filter((id) => !want.has(id));
}
