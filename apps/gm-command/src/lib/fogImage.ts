/**
 * Draws a map's fogged picture on the GM host: black everywhere except the uncovered rectangles. Covered ground is never part of
 * the file, so a phone or the cast display cannot recover it. The renderer is replaceable so tests can run without a canvas.
 */
import { pixelRects, type Fog } from "@blackbox/engines";

export type FogRenderer = (source: Blob, fog: Fog) => Promise<Blob | null>;

export const canvasFogRenderer: FogRenderer = async (source, fog) => {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  try {
    const bmp = await createImageBitmap(source);
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, c.width, c.height);
    for (const r of pixelRects(fog, c.width, c.height)) ctx.drawImage(bmp, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    const png = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (png && png.size <= 7.5 * 1024 * 1024) return png;
    return await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.85));
  } catch { return null; }
};

let renderer: FogRenderer = canvasFogRenderer;
/** For tests: replace how the fogged picture is drawn. Returns the previous renderer. */
export function setFogRenderer(r: FogRenderer): FogRenderer { const old = renderer; renderer = r; return old; }
export const renderFogged = (source: Blob, fog: Fog) => renderer(source, fog);
