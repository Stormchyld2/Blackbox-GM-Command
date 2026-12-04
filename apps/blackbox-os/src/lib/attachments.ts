/**
 * Pictures on a message (docs/BLACKBOX-OS-MAILBOX.md). A phone sends them inside the message request, which the sharing server
 * caps in size, so each picture is shrunk on the phone first. The total stays under MAX_TOTAL_BYTES. Pictures only: photos,
 * scans and maps. The recipient can view an attachment or save it to their phone.
 */
export const MAX_ATTACHMENTS = 3;
export const MAX_TOTAL_BYTES = 200 * 1024;
export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export interface OutgoingPicture { name: string; mime: string; size: number; data: string }
export type Shrink = (file: Blob, maxBytes: number) => Promise<Blob | null>;

const toBase64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",", 2)[1] ?? "");
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});

/** Browser shrink: draws the picture smaller and re-encodes it as JPEG until it fits. Null where the browser cannot do it. */
export const shrinkInBrowser: Shrink = async (file, maxBytes) => {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file.size <= maxBytes ? file : null;
  try {
    const bmp = await createImageBitmap(file);
    for (const edge of [1280, 960, 720, 512, 384]) {
      const k = Math.min(1, edge / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      for (const q of [0.8, 0.65, 0.5]) {
        const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", q));
        if (blob && blob.size <= maxBytes) return blob;
      }
    }
  } catch { /* fall through */ }
  return null;
};

/** Prepares the picked files for sending. Returns the pictures, or what is wrong. */
export async function prepareAttachments(files: File[], shrink: Shrink = shrinkInBrowser): Promise<{ items: OutgoingPicture[] } | { error: string }> {
  if (files.length > MAX_ATTACHMENTS) return { error: `A message carries at most ${MAX_ATTACHMENTS} pictures.` };
  const each = Math.floor(MAX_TOTAL_BYTES / Math.max(1, files.length));
  const items: OutgoingPicture[] = [];
  let total = 0;
  for (const f of files) {
    if (!PICTURE_TYPES.includes(f.type)) return { error: `${f.name || "That file"} is not a picture. Attach a photo or an image file.` };
    const small = f.size <= each ? f : await shrink(f, each);
    if (!small) return { error: `${f.name || "That picture"} is too large to send. Pick a smaller one.` };
    total += small.size;
    if (total > MAX_TOTAL_BYTES) return { error: "The pictures are too large to send together. Attach fewer or smaller ones." };
    items.push({ name: f.name || "picture", mime: small.type || f.type, size: small.size, data: await toBase64(small) });
  }
  return { items };
}
