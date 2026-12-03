/**
 * Effective Blackbox OS era for one profile (docs/BLACKBOX-OS-ERA-SELECTION.md). Pure: no storage, no network.
 * The character sheet is never converted; a different campaign era is only reported as a mismatch.
 */
export type OsEra = "core" | "signal-lost" | "dead-zone";

export interface EraProfile {
  /** The era the character sheet was made for. */
  sheetEra: OsEra;
  /** The last campaign era GM Command confirmed to this profile, if it ever did. */
  lastConfirmedEra?: OsEra;
}

export interface EraContext {
  /** True only while the sharing server is reachable and has just answered for this profile. */
  connected: boolean;
  /** The campaign era in that answer. Ignored unless connected. */
  gmEra?: OsEra;
}

export type EraSource = "sheet" | "gm" | "last-confirmed";

export interface ResolvedEra {
  era: OsEra;
  source: EraSource;
  /** The campaign era differs from the sheet's era. Shown to the player; never converts the sheet. */
  mismatch: boolean;
  /** The last confirmed era to store for this profile after this resolution. */
  confirmedEra?: OsEra;
}

export function resolveEra(p: EraProfile, ctx: EraContext): ResolvedEra {
  if (ctx.connected && ctx.gmEra) {
    return { era: ctx.gmEra, source: "gm", mismatch: ctx.gmEra !== p.sheetEra, confirmedEra: ctx.gmEra };
  }
  if (p.lastConfirmedEra) {
    return { era: p.lastConfirmedEra, source: "last-confirmed", mismatch: p.lastConfirmedEra !== p.sheetEra, confirmedEra: p.lastConfirmedEra };
  }
  return { era: p.sheetEra, source: "sheet", mismatch: false };
}

/** Storefront for an era (ERA-SELECTION.md "Storefront routing"). */
export const STOREFRONT: Record<OsEra, "cindrix-marketplace" | "shared-marketplace" | "dead-zone-suppliers"> = {
  core: "cindrix-marketplace",
  "signal-lost": "shared-marketplace",
  "dead-zone": "dead-zone-suppliers",
};
