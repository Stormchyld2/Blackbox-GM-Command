/** What a published view says about itself, so a player device can tell fresh from stale. */
export interface ViewStamp {
  era: string;
  /** The GM's in-world day count (F11 owns elapsed time; this only repeats it). */
  day: number;
  /** Counts up each time this character's view actually changes within one GM session. */
  revision: number;
  /** Random per GM session. A new epoch means revisions restarted; compare epoch before revision. */
  epoch: string;
}

export type Stamped<T> = T & { sync: ViewStamp };

export function newEpoch(random: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < 12; i++) out += Math.floor(random() * 16).toString(16);
  return out;
}

/** Tracks per-character revisions: unchanged content keeps its revision, changed content bumps it. */
export class RevisionCounter {
  private seen = new Map<string, { sig: string; revision: number }>();
  constructor(readonly epoch: string = newEpoch()) {}
  next(characterId: string, contentSignature: string): number {
    const prev = this.seen.get(characterId);
    if (prev && prev.sig === contentSignature) return prev.revision;
    const revision = (prev?.revision ?? 0) + 1;
    this.seen.set(characterId, { sig: contentSignature, revision });
    return revision;
  }
  forget(characterId: string) { this.seen.delete(characterId); }
}

/** Add the stamp without touching any existing view field. */
export function stampView<T extends object>(view: T, stamp: ViewStamp): Stamped<T> {
  return { ...view, sync: stamp };
}

/**
 * True when `incoming` is older than what the device already holds (same epoch, lower revision).
 * A different epoch is never "stale": the GM restarted, so the new view wins.
 */
export function isStale(held: ViewStamp | undefined, incoming: ViewStamp): boolean {
  if (!held || held.epoch !== incoming.epoch) return false;
  return incoming.revision < held.revision;
}
