import { settings } from "./settings.svelte";
/**
 * Print one element and nothing else. The creator can sit inside a host window
 * (GM Command's nav, top bar and scrolling view), so printing the page would
 * print all of that. Before printing, everything that is not on the path to the
 * sheet is marked hidden, and the path itself is freed from fixed heights and
 * scrolling so the sheet flows across pages. The marks come off afterwards.
 */
/** Letter with the 0.25 in page margin leaves 8 in by 10.5 in, in CSS pixels. */
const PAPER = { letter: { w: 768, h: 990, css: "Letter" }, a4: { w: 746, h: 1074, css: "A4" } } as const;

/**
 * Shrink every sheet page (an element with data-page) so that it prints on one Letter page instead of spilling
 * onto a second. Each page is laid out at a width that, after zoom, fills the paper, and the zoom is lowered until
 * the page is short enough. Returns a function that puts the page styles back.
 */
export function fitPages(root: Element): () => void {
  const { w: PRINT_WIDTH, h: PRINT_HEIGHT } = PAPER[settings.paper];
  const pages = Array.from(root.querySelectorAll<HTMLElement>("[data-page]"));
  for (const el of pages) {
    let z = 1;
    for (let i = 0; i < 5; i++) {
      el.style.width = `${PRINT_WIDTH / z}px`;
      el.style.zoom = String(z);
      const h = el.getBoundingClientRect().height;
      if (h <= PRINT_HEIGHT || h === 0) break;
      z = Math.max(0.5, z * (PRINT_HEIGHT / h) * 0.995);
    }
  }
  return () => pages.forEach((el) => { el.style.width = ""; el.style.zoom = ""; });
}

export function printOnly(target: Element, print: () => void = () => window.print(), title?: string): void {
  // Browsers and the Windows webview name a saved PDF after the page title, so use the character's name while printing.
  const oldTitle = document.title;
  if (title) document.title = title;
  const marked: Element[] = [];
  for (let node: Element | null = target; node && node !== document.documentElement; node = node.parentElement) {
    node.setAttribute("data-print-path", "");
    marked.push(node);
    if (node === document.body) continue;
    for (const sibling of Array.from(node.parentElement?.children ?? [])) {
      if (sibling !== node && !sibling.hasAttribute("data-print-path")) {
        sibling.setAttribute("data-print-hide", "");
        marked.push(sibling);
      }
    }
  }
  const unfit = fitPages(target);
  const paper = document.createElement("style");
  paper.textContent = `@page { size: ${PAPER[settings.paper].css}; margin: 0.25in; }`;
  document.head.appendChild(paper);
  const clear = () => {
    if (title) document.title = oldTitle;
    unfit();
    paper.remove();
    for (const el of marked) {
      el.removeAttribute("data-print-path");
      el.removeAttribute("data-print-hide");
    }
    window.removeEventListener("afterprint", clear);
  };
  window.addEventListener("afterprint", clear);
  try {
    print();
  } finally {
    // Browsers that print synchronously are done here; others fire afterprint.
    if (!("onafterprint" in window)) clear();
  }
}
