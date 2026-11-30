/**
 * Roll context: which field, if any, the active wizard step lets a dice roll fill.
 * The tray never writes anything by itself: the player clicks "Use for <field>",
 * and the change can be undone. Each step declares what a roll may fill, so no
 * rule is invented here.
 */
export interface RollFill {
  /** What the roll fills, for the button: "random occupation". */
  label: string;
  /** Apply a D100 result (1 to 100) and return how to undo it. */
  apply(total: number): () => void;
}

class RollContext {
  fill = $state<RollFill | null>(null);
  /** The roll already used, so one roll is not offered twice. */
  usedRollId = $state("");
  /** What the last fill did, and its undo. */
  done = $state<{ label: string; total: number; undo: () => void } | null>(null);

  set(fill: RollFill) {
    this.fill = fill;
  }
  clear(fill: RollFill) {
    if (this.fill === fill) this.fill = null;
  }
  use(rollId: string, total: number) {
    const fill = this.fill;
    if (!fill) return;
    this.usedRollId = rollId;
    this.done = { label: fill.label, total, undo: fill.apply(total) };
  }
  undo() {
    this.done?.undo();
    this.done = null;
  }
  reset() {
    this.fill = null;
    this.done = null;
    this.usedRollId = "";
  }
}
export const rollContext = new RollContext();

/** Map a D100 result onto one of n options, evenly: 1 to 100 spread across 0 to n-1. */
export const pickIndex = (total: number, n: number) => Math.min(n - 1, Math.floor(((total - 1) * n) / 100));
