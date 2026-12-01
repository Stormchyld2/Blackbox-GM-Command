/**
 * The app's own die roller for checkpoint rolls, for players without physical dice. It is
 * unbiased (rejection sampling on crypto randomness) and fills a field for the person to
 * see before it is recorded: nothing is recorded by the roll itself.
 */
export const rng = {
  roll(sides: number): number {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / sides) * sides;
    let x: number;
    do {
      crypto.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return (x % sides) + 1;
  },
};
