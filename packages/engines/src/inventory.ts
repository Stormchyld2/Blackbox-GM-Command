/** F17 shared inventory ledger. Pure transitions; host authenticates, approves and persists atomically. */
export type ItemCondition = "usable" | "degraded" | "unusable";
export interface InventoryLot {
  id: string;
  definitionId: string;
  ownerId: string;
  custodianId: string;
  locationId: string;
  unit: string;
  quantity: number;
  reserved: number;
  condition: ItemCondition;
  unitWeightOz: number;
  carried: boolean;
  asset: boolean;
}
export interface InventoryLedger {
  schemaVersion: 1;
  campaignId: string;
  revision: number;
  lots: InventoryLot[];
  applied: { id: string; fingerprint: string }[];
}
type Operation =
  | { kind: "receive"; lot: InventoryLot }
  | { kind: "reserve" | "release" | "consume"; lotId: string; quantity: number }
  | { kind: "transfer"; lotId: string; quantity: number; destination: Pick<InventoryLot,"ownerId"|"custodianId"|"locationId"|"carried">; newLotId: string };
export type InventoryCommand = Operation & { id: string; campaignId: string; expectedRevision: number };
export type InventoryResult = { ok: true; ledger: InventoryLedger; replay: boolean } | { ok: false; reason: string };
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
const nonempty = (s: string) => typeof s === "string" && s.trim().length > 0;
export function emptyInventory(campaignId: string): InventoryLedger {
  if (!nonempty(campaignId)) throw Error("Invalid inventory campaign");
  return {schemaVersion:1,campaignId,revision:0,lots:[],applied:[]};
}
export function validateInventory(ledger: InventoryLedger): boolean {
  return !!ledger && Array.isArray(ledger.lots) && Array.isArray(ledger.applied) && ledger.schemaVersion === 1 && nonempty(ledger.campaignId) && whole(ledger.revision)
    && new Set(ledger.lots.map(l => l?.id)).size === ledger.lots.length
    && new Set(ledger.applied.map(a => a?.id)).size === ledger.applied.length
    && ledger.applied.every(a => !!a && nonempty(a.id) && nonempty(a.fingerprint))
    && ledger.lots.every(l => !!l && [l.id,l.definitionId,l.ownerId,l.custodianId,l.locationId,l.unit].every(nonempty)
      && whole(l.quantity) && whole(l.reserved) && l.reserved <= l.quantity
      && Number.isFinite(l.unitWeightOz) && l.unitWeightOz >= 0
      && ["usable","degraded","unusable"].includes(l.condition)
      && typeof l.carried === "boolean" && typeof l.asset === "boolean"
      && !(l.asset && l.carried));
}
export const availableQuantity = (lot: InventoryLot): number => lot.quantity - lot.reserved;
export function carriedWeightOz(ledger: InventoryLedger, custodianId: string, locationId: string): number {
  if (!validateInventory(ledger)) throw new Error("Invalid inventory ledger");
  const result = ledger.lots.filter(l => l.custodianId === custodianId && l.locationId === locationId && l.carried && !l.asset)
    .reduce((sum,l) => sum + l.quantity * l.unitWeightOz,0);
  if (!Number.isFinite(result) || result > Number.MAX_SAFE_INTEGER) throw new Error("Inventory mass overflow");
  return result;
}
export function applyInventoryCommand(ledger: InventoryLedger, command: InventoryCommand): InventoryResult {
  const fail = (reason: string): InventoryResult => ({ok:false,reason});
  if (!validateInventory(ledger)) return fail("invalid_ledger");
  if (command.campaignId !== ledger.campaignId || !nonempty(command.id)) return fail("scope");
  if (command.kind === "receive") {
    const l = command.lot;
    if (!l || !validateInventory({...emptyInventory(ledger.campaignId),lots:[l]}) || l.quantity < 1 || l.reserved !== 0) return fail("invalid_receipt");
    const fingerprint = JSON.stringify(["receive",l.id,l.definitionId,l.ownerId,l.custodianId,l.locationId,l.unit,l.quantity,l.reserved,l.condition,l.unitWeightOz,l.carried,l.asset]);
    const previous = ledger.applied.find(a=>a.id===command.id);
    if(previous) return previous.fingerprint===fingerprint ? {ok:true,ledger,replay:true} : fail("id_conflict");
    if(command.expectedRevision!==ledger.revision || !whole(ledger.revision+1)) return fail("revision");
    if(ledger.lots.some(x=>x.id===l.id)) return fail("duplicate_lot");
    return {ok:true,replay:false,ledger:{...ledger,revision:ledger.revision+1,lots:[...ledger.lots,{...l}],applied:[...ledger.applied,{id:command.id,fingerprint}]}};
  }
  const destination = command.kind === "transfer" ? command.destination : null;
  const fingerprint = JSON.stringify([command.kind,command.lotId,command.quantity,
    destination ? [destination.ownerId,destination.custodianId,destination.locationId,destination.carried] : null,
    command.kind === "transfer" ? command.newLotId : null]);
  const previous = ledger.applied.find(a => a.id === command.id);
  if (previous) return previous.fingerprint === fingerprint ? {ok:true,ledger,replay:true} : fail("id_conflict");
  if (command.expectedRevision !== ledger.revision || !whole(ledger.revision + 1)) return fail("revision");
  if (!whole(command.quantity) || command.quantity === 0) return fail("quantity");
  const source = ledger.lots.find(l => l.id === command.lotId);
  if (!source) return fail("lot_missing");
  const lot = {...source};
  const q = command.quantity;
  const lots = ledger.lots.map(l => l.id === lot.id ? lot : l);
  switch (command.kind) {
    case "reserve":
      if (q > availableQuantity(lot)) return fail("insufficient_available");
      lot.reserved += q; break;
    case "release":
      if (q > lot.reserved) return fail("insufficient_reserved");
      lot.reserved -= q; break;
    case "consume":
      if (q > availableQuantity(lot)) return fail("insufficient_available");
      lot.quantity -= q; break;
    case "transfer": {
      if (q > availableQuantity(lot)) return fail("insufficient_available");
      const d = command.destination;
      if (!d || ![d.ownerId,d.custodianId,d.locationId,command.newLotId].every(nonempty)
          || typeof d.carried !== "boolean" || (lot.asset && d.carried)
          || lots.some(l => l.id === command.newLotId)) return fail("invalid_destination");
      lot.quantity -= q;
      lots.push({...lot,id:command.newLotId,ownerId:d.ownerId,custodianId:d.custodianId,locationId:d.locationId,carried:d.carried,quantity:q,reserved:0});
      break;
    }
    default: return fail("unknown_operation");
  }
  const next: InventoryLedger = {...ledger,revision:ledger.revision+1,lots,applied:[...ledger.applied,{id:command.id,fingerprint}]};
  return validateInventory(next) ? {ok:true,ledger:next,replay:false} : fail("invalid_result");
}
