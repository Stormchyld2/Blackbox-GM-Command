/**
 * Characters that players made on their own device and sent for the GM to accept (Blackbox OS standalone creation).
 * They wait in the finance ledger's pending list (so they are saved and backed up with the campaign) and change nothing
 * until the GM accepts. Accepting brings the sheet in as the player character it was sent for.
 */
import { pendingSubmissions, resolveSubmission, type FinanceLedger } from "@blackbox/engines";
import { campaign } from "./campaign.svelte";
import { characters, normalizeCharacter } from "./characters.svelte";
import { runFinance } from "./finance.svelte";

export interface Waiting {
  id: string;
  characterId: string;
  pcName: string;
  name: string;
  occupation: string;
  version: number;
  /** An earlier version of this sheet is already in this campaign (accepting updates it). */
  update: boolean;
}

export function waitingSubmissions(): Waiting[] {
  const l = $state.snapshot(campaign.value.finance) as FinanceLedger;
  return pendingSubmissions(l).map((s) => ({
    id: s.id,
    characterId: s.characterId,
    pcName: String(campaign.value.pcs.find((p) => p.id === s.characterId)?.name || "Unnamed character"),
    name: String(s.sheet.name || "Unnamed"),
    occupation: String(s.sheet.occupation || ""),
    version: s.version,
    update: characters.list.some((c) => c.id === s.sheetId),
  }));
}

/** GM-only fields a player must never set for themselves. They are reset on the way in. */
export function sanitizedForGm(sheet: Record<string, unknown>, sheetId: string, pcId: string) {
  const c = normalizeCharacter({ ...sheet, id: sheetId });
  return { ...c, partyId: pcId, gmBuild: false, approved: [], startingStanding: [], campaignRules: {}, history: [] };
}

/** Returns "" on success, or what went wrong. Nothing changes on failure. */
export function acceptSubmission(id: string): string {
  const l = $state.snapshot(campaign.value.finance) as FinanceLedger;
  const s = pendingSubmissions(l).find((x) => x.id === id);
  if (!s) return "That character is no longer waiting.";
  if (!campaign.value.pcs.some((p) => p.id === s.characterId)) return "The player character this was sent for is not in the campaign.";
  // Import first: if the ledger save fails, the request stays waiting and accepting again replaces the same sheet.
  characters.importCharacter(sanitizedForGm(s.sheet, s.sheetId, s.characterId), "replace");
  const r = runFinance((led) => {
    const d = resolveSubmission(led, id, { accept: true });
    return "error" in d ? { ok: false as const, error: d.error } : { ok: true as const, ledger: d.ledger, notes: [] };
  });
  return r.ok ? "" : r.error;
}

export function declineSubmission(id: string, reason: string): string {
  const r = runFinance((led) => {
    const d = resolveSubmission(led, id, { accept: false, reason });
    return "error" in d ? { ok: false as const, error: d.error } : { ok: true as const, ledger: d.ledger, notes: [] };
  });
  return r.ok ? "" : r.error;
}
