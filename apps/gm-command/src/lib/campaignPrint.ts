import { COLLECTION_BY_KEY, type CollectionKey, type Item } from "./collections";
import { exportImages, imageIds } from "./handoutImages";

export const PRINTABLE_COLLECTIONS: CollectionKey[] = ["sessions", "npcs", "clues", "handouts"];
const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
export function campaignPrintHtml(name: string, key: CollectionKey, items: Item[], images: Record<string, unknown> = {}): string {
  if (!PRINTABLE_COLLECTIONS.includes(key)) throw new Error("Collection is not printable.");
  const spec = COLLECTION_BY_KEY[key];
  const records = items.map(item => {
    const fields = spec.fields.filter(f => !f.hidden).map(f => {
      const value = item[f.key];
      const label = f.options?.find(o => o.value === value)?.label;
      const formatted = f.type === "bool" ? (value ? "Yes" : "No") : label ?? value;
      return '<dt>' + escape(f.label) + '</dt><dd>' + escape(formatted) + '</dd>';
    }).join("");
    const pictures = key === "handouts" ? imageIds(item.images).map(id => {
      const image = images[id] as { type?: string; data?: string; name?: string } | undefined;
      if (!image || !/^image\/(png|jpeg|webp|gif|bmp)$/.test(image.type ?? "") || !/^[A-Za-z0-9+/=]+$/.test(image.data ?? "")) return '<p>Image unavailable</p>';
      return '<figure><img alt="' + escape(image.name) + '" src="data:' + escape(image.type) + ';base64,' + escape(image.data) + '"><figcaption>' + escape(image.name) + '</figcaption></figure>';
    }).join("") : "";
    return '<article><h2>' + escape(spec.summary(item) || "Untitled") + '</h2><dl>' + fields + '</dl>' + pictures + '</article>';
  }).join("");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + escape(spec.title) + '</title><style>@page{margin:15mm}body{font:11pt system-ui,sans-serif;color:#111;background:white}h1{font-size:20pt}h2{font-size:14pt;border-bottom:1px solid #888}header{border-bottom:2px solid #111}article{margin:1em 0;break-inside:avoid}dl{display:grid;grid-template-columns:minmax(110px,30%) 1fr;gap:4px 10px}dt{font-weight:bold}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}figure{margin:12px 0;break-inside:avoid}img{max-width:100%;max-height:180mm;object-fit:contain}figcaption{font-size:9pt} .warning{font-weight:bold}</style></head><body><header><h1>' + escape(name || "Unnamed campaign") + ' — ' + escape(spec.title) + '</h1><p class="warning">GM COPY — may contain private campaign information. Do not distribute to players.</p></header>' + (records || '<p>No records.</p>') + '</body></html>';
}
export async function printCampaignRecords(name: string, key: CollectionKey, items: Item[]): Promise<void> {
  const popup = window.open("", "_blank");
  if (!popup) throw new Error("Print window blocked. Allow popups and retry.");
  try {
    const images = key === "handouts" ? await exportImages(items.flatMap(item => imageIds(item.images))) : {};
    popup.document.open();
    popup.document.write(campaignPrintHtml(name, key, items, images));
    popup.document.close();
    await Promise.all(Array.from(popup.document.images).map(img => img.decode().catch(() => {})));
    popup.focus();
    popup.print();
  } catch (e) { popup.close(); throw e; }
}
