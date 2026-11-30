/**
 * Print one element and nothing else. The creator can sit inside a host window
 * (GM Command's nav, top bar and scrolling view), so printing the page would
 * print all of that. Before printing, everything that is not on the path to the
 * sheet is marked hidden, and the path itself is freed from fixed heights and
 * scrolling so the sheet flows across pages. The marks come off afterwards.
 */
export function printOnly(target: Element, print: () => void = () => window.print()): void {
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
  const clear = () => {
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
