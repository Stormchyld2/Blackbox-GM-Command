import { PORTRAIT_MAX_CHARS } from "@blackbox/sheet-ui";

/** The portrait box shows this shape (the frame's inner panel is 978 x 1244). */
export const PORTRAIT_W = 360;
export const PORTRAIT_H = 458;

export interface PortraitChoice {
  id: string;
  label: string;
  /** A data URL, so a chosen portrait is stored with the character and works offline. */
  src: string;
}

/** Photos dropped into src/assets/portraits are inlined at build time and offered first. */
const files = import.meta.glob("../assets/portraits/*.{jpg,jpeg,png,webp}", { eager: true, query: "?inline", import: "default" }) as Record<string, string>;
const photos: PortraitChoice[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, src]) => ({ id: `photo:${path.split("/").pop()}`, label: (path.split("/").pop() ?? "").replace(/\.[a-z]+$/i, "").replace(/[-_]+/g, " "), src }));

const svg = (bg: string, skin: string, hair: string, shirt: string, hairShape: "short" | "long" | "bald") =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PORTRAIT_W} ${PORTRAIT_H}"><rect width="100%" height="100%" fill="${bg}"/>` +
      `<path d="M30 ${PORTRAIT_H} C40 360 110 330 180 330 C250 330 320 360 330 ${PORTRAIT_H}Z" fill="${shirt}"/>` +
      `<rect x="150" y="270" width="60" height="70" rx="20" fill="${skin}"/>` +
      (hairShape === "long" ? `<path d="M100 200 C100 90 260 90 260 200 L275 340 L240 340 L240 210 L120 210 L120 340 L85 340Z" fill="${hair}"/>` : "") +
      `<ellipse cx="180" cy="200" rx="68" ry="84" fill="${skin}"/>` +
      (hairShape === "short" ? `<path d="M110 190 C105 100 255 100 250 190 C230 150 130 150 110 190Z" fill="${hair}"/>` : "") +
      (hairShape === "long" ? `<path d="M110 200 C110 110 250 110 250 200 C225 160 135 160 110 200Z" fill="${hair}"/>` : "") +
      `</svg>`,
  );

/** Neutral silhouettes, shown with any photos; there are no stock photos in the app. */
export const SILHOUETTES: PortraitChoice[] = [
  { id: "silhouette:grey-short", label: "Silhouette, short hair", src: svg("#9aa3ab", "#c9b6a4", "#3a3a3a", "#4a5560", "short") },
  { id: "silhouette:grey-long", label: "Silhouette, long hair", src: svg("#a7a29b", "#b99b83", "#2c2420", "#5a4a4a", "long") },
  { id: "silhouette:grey-bald", label: "Silhouette, no hair", src: svg("#8f9aa3", "#8a6a55", "#222", "#3b4a3d", "bald") },
  { id: "silhouette:red-short", label: "Silhouette, short hair (red)", src: svg("#7a2a2a", "#d8c3ad", "#6b4a2a", "#2d2d33", "short") },
  { id: "silhouette:red-long", label: "Silhouette, long hair (red)", src: svg("#6d2f2f", "#e0c8b0", "#1d1d1d", "#363636", "long") },
];

export const PORTRAIT_CHOICES: PortraitChoice[] = [...photos, ...SILHOUETTES];

/**
 * Turn a picked picture file into a small portrait data URL: centre-cropped to the frame's shape and
 * scaled down, so the character file stays small. Throws a readable message on anything that is not
 * a usable image.
 */
export async function fileToPortrait(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPG or WebP picture.");
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("The picture could not be read."));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = raw;
    // An environment that never decodes images (no canvas) must not hang the picker.
    setTimeout(() => resolve(null), 1500);
  });
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const ctx = img && canvas ? canvas.getContext("2d") : null;
  if (!img || !ctx || !canvas) {
    // No canvas available: keep the original only if it is already small.
    if (raw.length <= PORTRAIT_MAX_CHARS) return raw;
    throw new Error("The picture is too large to keep with the character. Use a smaller one.");
  }
  const want = PORTRAIT_W / PORTRAIT_H;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (sw / sh > want) sw = Math.round(sh * want);
  else sh = Math.round(sw / want);
  const sx = Math.round((img.naturalWidth - sw) / 2);
  const sy = Math.round((img.naturalHeight - sh) / 2);
  canvas.width = PORTRAIT_W;
  canvas.height = PORTRAIT_H;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, PORTRAIT_W, PORTRAIT_H);
  const out = canvas.toDataURL("image/jpeg", 0.85);
  if (out.length > PORTRAIT_MAX_CHARS) throw new Error("The picture is too large to keep with the character. Use a smaller one.");
  return out;
}
