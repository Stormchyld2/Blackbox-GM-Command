/** One D100 from the shared dice tray, read back as a number (null when the tray gave no single D100). */
import { diceTray } from "@blackbox/dice-tray";

export async function rollOneD100(): Promise<number | null> {
  await diceTray.quickRoll("d100");
  await new Promise((r) => setTimeout(r, 0));
  const latest = diceTray.history.latest;
  return latest && latest.dice.length === 1 && latest.dice[0].type === "d100" ? latest.natural : null;
}

/** One D20 from the shared tray, the same way. */
export async function rollOneD20(): Promise<number | null> {
  await diceTray.quickRoll("d20");
  await new Promise((r) => setTimeout(r, 0));
  const latest = diceTray.history.latest;
  return latest && latest.dice.length === 1 && latest.dice[0].type === "d20" ? latest.natural : null;
}
