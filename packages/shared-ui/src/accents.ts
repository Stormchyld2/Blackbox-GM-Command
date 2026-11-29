/** Selectable interface accents. The Blackbox logo stays red regardless. */
export const ACCENTS = [
  { id: "crimson", label: "Muted crimson", swatch: "#a82d32" },
  { id: "frost", label: "Frost blue", swatch: "#6f96b5" },
  { id: "silver", label: "Neutral silver", swatch: "#a9aeb4" },
] as const;

export type AccentId = (typeof ACCENTS)[number]["id"];
