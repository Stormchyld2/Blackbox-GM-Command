/**
 * What changed for this player between two confirmed views from GM Command.
 * Built only from what the view already contains, so a notice can never say
 * more than the player is already allowed to see.
 */
import type { CachedView } from "./profiles";
import type { SectionId } from "./sections";

export interface Notice { title: string; text: string; section?: SectionId }

const ids = (l?: { id: string }[]) => new Set((l ?? []).map((x) => x.id));

export function diffView(prev: CachedView | null, next: CachedView): Notice[] {
  // First sync, another character or another campaign: nothing is "new" yet.
  if (!prev || prev.characterId !== next.characterId || prev.campaignId !== next.campaignId) return [];
  const out: Notice[] = [];
  const fresh = <T extends { id: string }>(a: T[] | undefined, b: T[] | undefined) => (a === undefined ? [] : (b ?? []).filter((x) => !ids(a).has(x.id)));

  for (const c of fresh(prev.clues, next.clues)) out.push({ title: "New clue", text: c.title || c.text, section: "evidence" });
  for (const e of fresh(prev.evidence, next.evidence)) out.push({ title: "New evidence", text: e.title, section: "evidence" });
  for (const m of fresh(prev.maps, next.maps)) out.push({ title: "New map", text: m.name, section: "maps" });
  for (const m of next.maps ?? []) if (m.live && prev.maps?.some((p) => p.id === m.id && !p.live)) out.push({ title: "Map on the table", text: m.name, section: "maps" });
  for (const c of fresh(prev.contacts, next.contacts)) out.push({ title: "New contact", text: c.name, section: "contacts" });
  for (const m of fresh(prev.mail, next.mail).filter((x) => x.direction === "in")) out.push({ title: "New message", text: m.from ? `From ${m.from}` : "", section: "mailbox" });
  for (const j of fresh(prev.missions, next.missions)) out.push({ title: "New job on the board", text: j.title, section: "missions" });

  if (prev.combat !== undefined) {
    const a = prev.combat, b = next.combat ?? null;
    if (!a && b) out.push({ title: "Combat begins", text: `Round ${b.round}` });
    else if (a && !b) out.push({ title: "Combat ended", text: "" });
    else if (a && b) {
      if (b.round > a.round) out.push({ title: `Round ${b.round} begins`, text: "" });
      if (b.yourTurn && !a.yourTurn) out.push({ title: "It's your turn", text: `Round ${b.round}` });
    }
  }
  return out;
}
