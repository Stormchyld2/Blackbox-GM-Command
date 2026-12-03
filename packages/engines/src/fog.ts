/**
 * Fog of war for shared maps (owner ruling R5). The GM uncovers rectangles of a map. A player's copy is the map image with every
 * uncovered area kept and everything else painted over, rendered on the GM host, so covered ground is never part of the file a
 * phone receives. Pins in covered ground are not sent either. With fog off the whole map is shared as before. Pure helpers only;
 * drawing the picture happens on the GM host.
 */
export interface FogRect { x: number; y: number; w: number; h: number }
export interface Fog { enabled: boolean; rects: FogRect[] }
export const MAX_FOG_RECTS = 100;
/** The smallest area worth uncovering, as a fraction of the map's width or height. */
export const MIN_FOG_SIDE = 0.01;
export const emptyFog = (): Fog => ({ enabled: false, rects: [] });

const clamp01 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
export function normalizeFog(raw: unknown): Fog {
  const r = (raw && typeof raw === "object" ? raw : {}) as { enabled?: unknown; rects?: unknown };
  const rects: FogRect[] = [];
  for (const q of (Array.isArray(r.rects) ? r.rects : []).slice(0, MAX_FOG_RECTS) as Record<string, unknown>[]) {
    if (!q || typeof q !== "object") continue;
    const x = clamp01(q.x), y = clamp01(q.y);
    const w = Math.min(1 - x, clamp01(q.w)), h = Math.min(1 - y, clamp01(q.h));
    if (w >= MIN_FOG_SIDE && h >= MIN_FOG_SIDE) rects.push({ x, y, w, h });
  }
  return { enabled: r.enabled === true, rects };
}

/** The rectangle between two corners (in any order), or null when it is too small to matter. */
export function rectBetween(a: { x: number; y: number }, b: { x: number; y: number }): FogRect | null {
  const x = clamp01(Math.min(a.x, b.x)), y = clamp01(Math.min(a.y, b.y));
  const w = clamp01(Math.max(a.x, b.x)) - x, h = clamp01(Math.max(a.y, b.y)) - y;
  return w >= MIN_FOG_SIDE && h >= MIN_FOG_SIDE ? { x, y, w, h } : null;
}

export const pointRevealed = (fog: Fog, x: number, y: number): boolean => !fog.enabled || fog.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);

/** A stable label for what is uncovered, so a changed reveal is a different file. */
export const fogSig = (fog: Fog): string => (fog.enabled ? fog.rects.map((r) => [r.x, r.y, r.w, r.h].map((n) => n.toFixed(4)).join(",")).join(";") || "covered" : "off");
/** The key under which the GM host prepares a map's fogged image. */
export const fogKey = (mapId: string, fog: Fog): string => `fog:${mapId}:${fogSig(fog)}`;

/** The uncovered areas in pixels for an image of this size (whole pixels, inside the image). */
export function pixelRects(fog: Fog, width: number, height: number): { x: number; y: number; w: number; h: number }[] {
  return fog.rects.map((r) => {
    const x = Math.max(0, Math.floor(r.x * width)), y = Math.max(0, Math.floor(r.y * height));
    return { x, y, w: Math.min(width - x, Math.ceil(r.w * width)), h: Math.min(height - y, Math.ceil(r.h * height)) };
  }).filter((r) => r.w > 0 && r.h > 0);
}
