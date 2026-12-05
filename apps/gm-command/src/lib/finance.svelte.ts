/**
 * Glue between the campaign and the Cindrix Financial ledger (packages/engines). The ledger functions are pure; this
 * runs one, saves the whole campaign, and reports success only after the save worked.
 */
import { characterMigrationRows, commerceMigrationRows, addNotices, systemNotices, type FinanceLedger, type MailMessage, type Result, type EraKey } from "@blackbox/engines";
import { campaign } from "./campaign.svelte";
import { settings } from "./settings.svelte";
import { characters } from "./characters.svelte";

export type Outcome = { ok: true; notes: string[] } | { ok: false; error: string };

export const ledger = (): FinanceLedger => campaign.value.finance;
export const era = (): EraKey => settings.value.era;
export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

/** Cents as a dollar string. */
export const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A typed dollar amount as whole cents, or null when it is not a valid amount. */
export function toCents(text: string): number | null {
  const t = text.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * 100);
  return Number.isSafeInteger(c) ? c : null;
}

/** Run a ledger operation on a snapshot and commit it. A failed save leaves everything as it was. */
export function runFinance(op: (l: FinanceLedger) => Result): Outcome {
  let result: Result;
  try { result = op($state.snapshot(campaign.value.finance) as FinanceLedger); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "The change could not be applied." }; }
  if (!result.ok) return { ok: false, error: result.error };
  // A no-op (duplicate request, already processed) hands back the same ledger: nothing to save.
  if (JSON.stringify(result.ledger) === JSON.stringify($state.snapshot(campaign.value.finance))) return { ok: true, notes: result.notes };
  // Orders and monthly statements this change caused are written to the mailbox in the same save.
  const before = $state.snapshot(campaign.value.finance) as FinanceLedger;
  const mailNow = $state.snapshot(campaign.value.mail) as MailMessage[];
  const withNotices = addNotices(mailNow, systemNotices(before, result.ledger, era(), campaign.value.calendar.day));
  if (!campaign.commitFinance(result.ledger, withNotices === mailNow ? undefined : withNotices)) return { ok: false, error: (campaign.persistenceError || "Save failed") + " Nothing was changed." };
  return { ok: true, notes: result.notes };
}

export interface PcRow { id: string; name: string; portrait: string; sheetId: string; setting: string }
/** The campaign's player characters, each with the portrait of the sheet linked through the Party entry (if any). */
export function pcRows(): PcRow[] {
  return campaign.value.pcs.map((p) => {
    const sheet = characters.list.find((c) => c.partyId === p.id);
    return { id: p.id, name: String(p.name || "Unnamed character"), portrait: sheet?.portrait ?? "", sheetId: sheet?.id ?? "", setting: sheet?.setting ?? "BP" };
  });
}
/** Starting cash and bank taken from the linked sheet, once, when a character has no finance profile yet. */
export function sheetSeed(pcId: string): { cash: number; bank: number } {
  const sheet = characters.list.find((c) => c.partyId === pcId);
  if (!sheet) return { cash: 0, bank: 0 };
  const total = (sheet.startingFunds || 2500) * 100;
  const cash = Math.min(total, sheet.cash * 100);
  return { cash, bank: total - cash };
}

/** Explicit GM migration entry point. Sources remain intact for audit and recovery.
 * Do not call automatically from sheet edits or campaign loading.
 */
export function migrateLinkedInventory(): {ok:true;imported:number}|{ok:false;reason:string} {
  try {
    const c=campaign.value;
    const rows=[...characterMigrationRows(c.id,c.pcs.map(p=>p.id),characters.list),...commerceMigrationRows(c.finance)];
    return campaign.migrateInventory(rows);
  } catch(e) { return {ok:false,reason:e instanceof Error?e.message:"Migration failed"}; }
}
