import type { Action } from "svelte/action";

/**
 * On a phone, wide tables become stacked cards (see .cards in theme.css). The card
 * shows each cell's column name, taken from the header row, so the content is the same.
 */
export const cardLabels: Action<HTMLTableElement> = (table) => {
  const label = () => {
    const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
    for (const row of table.querySelectorAll("tbody tr")) {
      [...row.children].forEach((cell, i) => {
        if (cell instanceof HTMLElement && !cell.hasAttribute("colspan") && heads[i]) cell.dataset.label = heads[i];
      });
    }
  };
  label();
  const observer = new MutationObserver(label);
  observer.observe(table, { childList: true, subtree: true });
  return { destroy: () => observer.disconnect() };
};
