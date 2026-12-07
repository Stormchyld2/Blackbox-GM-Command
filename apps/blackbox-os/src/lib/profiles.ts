/**
 * Profiles that link this device to a character on a GM Command sharing server. They live in the same storage keys as the
 * Cindrix Financial page (apps/blackbox-os-web/player.html), which keeps its own queue and cached view per profile, so the
 * shell and that page always agree. A profile is optional: with none, Blackbox OS runs standalone.
 */
export interface Profile {
  token: string;
  /** Address of the GM Command sharing server, e.g. http://192.168.1.5:8788 */
  base: string;
  name: string;
}
export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const KEY_PROFILES = "bb-os-profiles";
export const KEY_ACTIVE = "bb-os-active";
const queueKey = (t: string) => "bb-os-queue:" + t;
const stateKey = (t: string) => "bb-os-state:" + t;

function load<T>(store: Store, key: string, fallback: T): T {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function listProfiles(store: Store): Profile[] {
  const raw = load<unknown>(store, KEY_PROFILES, []);
  return Array.isArray(raw)
    ? raw.filter((p): p is Profile => !!p && typeof (p as Profile).token === "string").map((p) => ({ token: p.token, base: String(p.base ?? ""), name: String(p.name ?? "") }))
    : [];
}

export function activeToken(store: Store): string {
  const list = listProfiles(store);
  const a = store.getItem(KEY_ACTIVE) ?? "";
  return list.some((p) => p.token === a) ? a : (list[0]?.token ?? "");
}

export const setActive = (store: Store, token: string) => store.setItem(KEY_ACTIVE, token);

/** The same acceptance rule as the finance page: a full link, or a key plus the GM's address. Returns "" on success. */
export function addProfile(store: Store, link: string, address = ""): string {
  const text = String(link || "").trim();
  let token = text;
  let base = String(address || "").trim().replace(/\/+$/, "");
  const m = text.match(/^(https?:\/\/[^/?#]+)[^?#]*\?(?:[^#]*&)?t=([A-Za-z0-9_-]+)/);
  if (m) { base = m[1]; token = m[2]; }
  if (!/^[A-Za-z0-9_-]{8,}$/.test(token)) return "That does not look like a link or key from your GM.";
  const list = listProfiles(store);
  const have = list.find((p) => p.token === token);
  if (have) { if (base) have.base = base; } else list.push({ token, base, name: "" });
  try {
    store.setItem(KEY_PROFILES, JSON.stringify(list));
    setActive(store, token);
  } catch {
    return "This device could not save the profile. Free some space and try again.";
  }
  return "";
}

/** Removes the profile and what the finance page keeps for it. Callers must have asked the player first. */
export function removeProfile(store: Store, token: string) {
  const list = listProfiles(store).filter((p) => p.token !== token);
  store.setItem(KEY_PROFILES, JSON.stringify(list));
  store.removeItem(queueKey(token));
  store.removeItem(stateKey(token));
  store.removeItem("bb-os-submit:" + token);
  if ((store.getItem(KEY_ACTIVE) ?? "") === token) store.setItem(KEY_ACTIVE, list[0]?.token ?? "");
}

export function pendingRequests(store: Store, token: string): number {
  const q = load<unknown>(store, queueKey(token), []);
  return Array.isArray(q) ? q.length : 0;
}

/** What GM Command last confirmed for this profile (the cached view), or null if never synced. */
export interface CachedView {
  name: string;
  campaignId?: string;
  characterId?: string;
  acks?: { id: string; status: string; message: string }[];
  balances?: { bank: number; cash: number; accessible: number };
  sync?: { era: string; day: number; revision: number; epoch: string };
  character?: { occupation?: string; conditions?: string[]; portrait?: string; setting?: string } | null;
  /** The jobs this character may see (undefined when GM Command is too old to share them). */
  missions?: import("@blackbox/engines").PlayerMission[];
  /** Handouts the GM shared with this character, and the contacts the GM chose to share. Undefined for an older GM Command. */
  evidence?: import("@blackbox/engines").SharedEvidence[];
  contacts?: import("@blackbox/engines").SharedContact[];
  /** Clues the GM shared (title, text and place only). Undefined for an older GM Command. */
  clues?: import("@blackbox/engines").SharedClue[];
  /** This character's mail and who they can write to. Undefined for an older GM Command. */
  /** Maps the GM shared with this character (clean image plus the pins the GM turned on). Undefined for an older GM Command. */
  maps?: import("@blackbox/engines").SharedMap[];
  mail?: import("@blackbox/engines").PlayerMail[];
  mailTo?: { id: string; name: string }[];
  /** A fight is running: the round and whether it is this character's turn. Null when none; undefined for an older GM Command. */
  combat?: { round: number; yourTurn: boolean } | null;
}
export const cachedView = (store: Store, token: string): CachedView | null => load<CachedView | null>(store, stateKey(token), null);
