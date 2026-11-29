/** The three games. The era chosen in the top bar drives era-sensitive content. */
export type EraId = "core" | "signal-lost" | "dead-zone";

export const ERAS: { id: EraId; label: string; full: string; status: string }[] = [
  { id: "core", label: "Core", full: "Blackbox Protocol (2026)", status: "Full rules" },
  { id: "signal-lost", label: "Signal Lost", full: "Blackbox: Signal Lost", status: "Outline only so far. Core mechanics are shared." },
  { id: "dead-zone", label: "Dead Zone", full: "Blackbox: Dead Zone", status: "Outline only so far. Core mechanics are shared." },
];

export const isEra = (v: unknown): v is EraId => ERAS.some((e) => e.id === v);
export const eraInfo = (id: EraId) => ERAS.find((e) => e.id === id)!;
