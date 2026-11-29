/**
 * Svelte action for a scroll area without a visible vertical scroll bar:
 * sets data-more-below / data-more-above on the element's parent while
 * there is content out of view, so CSS can show a soft fade as the cue.
 */
export function scrollCue(node: HTMLElement) {
  const host = node.parentElement ?? node;
  const update = () => {
    const below = node.scrollHeight - node.scrollTop - node.clientHeight > 2;
    const above = node.scrollTop > 2;
    host.toggleAttribute("data-more-below", below);
    host.toggleAttribute("data-more-above", above);
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
  observer?.observe(node);
  for (const child of Array.from(node.children)) observer?.observe(child);
  node.addEventListener("scroll", update, { passive: true });
  update();
  return {
    destroy() {
      observer?.disconnect();
      node.removeEventListener("scroll", update);
    },
  };
}
