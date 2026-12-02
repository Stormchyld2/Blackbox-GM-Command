/** One D100 from the creator's own unbiased roller. */
import { rng } from "./dice";

export async function rollOneD100(): Promise<number | null> {
  return rng.roll(100);
}

/** One D20, the same way. */
export async function rollOneD20(): Promise<number | null> {
  return rng.roll(20);
}
