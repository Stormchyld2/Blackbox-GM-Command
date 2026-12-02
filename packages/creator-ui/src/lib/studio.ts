import { PORTRAIT_H, PORTRAIT_W } from "./portraits";

/** The edits the Portrait Studio can make to a picture. All are undone by resetting to these defaults. */
export interface StudioParams {
  /** 1 fills the frame; larger crops in. */
  zoom: number;
  /** Pan, as a share of the frame (-0.5 to 0.5), applied after rotation. */
  panX: number;
  panY: number;
  /** Quarter turns (0-3) plus a fine tilt in degrees. */
  turns: number;
  tilt: number;
  flip: boolean;
  /** Percent: 100 is unchanged. */
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: boolean;
}

export const STUDIO_DEFAULTS: StudioParams = { zoom: 1, panX: 0, panY: 0, turns: 0, tilt: 0, flip: false, brightness: 100, contrast: 100, saturation: 100, grayscale: false };

export const studioFilter = (p: StudioParams) => `brightness(${p.brightness}%) contrast(${p.contrast}%) saturate(${p.saturation}%) grayscale(${p.grayscale ? 100 : 0}%)`;

/** The scale that makes the (rotated) picture just cover the frame at zoom 1. */
export function coverScale(imgW: number, imgH: number, turns: number, tilt: number): number {
  const quarter = turns % 2 === 1;
  const w = quarter ? imgH : imgW;
  const h = quarter ? imgW : imgH;
  const a = (Math.abs(tilt) * Math.PI) / 180;
  // The tilted picture must still cover the frame: its bounding box grows by the tilt.
  const need = (PORTRAIT_W * Math.cos(a) + PORTRAIT_H * Math.sin(a)) / w;
  const needH = (PORTRAIT_H * Math.cos(a) + PORTRAIT_W * Math.sin(a)) / h;
  return Math.max(need, needH);
}

/** Draw the picture with the edits into a canvas the size of the portrait frame. Returns false when the canvas has no 2D context. */
export function drawStudio(canvas: HTMLCanvasElement, img: CanvasImageSource & { width: number; height: number }, p: StudioParams): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = PORTRAIT_W;
  canvas.height = PORTRAIT_H;
  ctx.fillStyle = "#8d949b";
  ctx.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
  ctx.save();
  ctx.filter = studioFilter(p);
  ctx.translate(PORTRAIT_W / 2 + p.panX * PORTRAIT_W, PORTRAIT_H / 2 + p.panY * PORTRAIT_H);
  ctx.rotate(((p.turns * 90 + p.tilt) * Math.PI) / 180);
  const s = coverScale(img.width, img.height, p.turns, p.tilt) * p.zoom;
  ctx.scale(p.flip ? -s : s, s);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();
  return true;
}
