# @blackbox/dice-tray

The Blackbox Protocol dice tray, from `Stormchyld2/dice-tray-standalone`
(see docs/decisions/0002-dice-tray-reuse.md). D4 to D20 plus a real single
100-faced D100, physics dice, history, advantage/disadvantage and D100/D20
quick rolls.

Embed it in an app:

```ts
// vite.config.ts
import { diceTray } from "@blackbox/dice-tray/vite";
export default defineConfig({
  plugins: [...diceTray(), svelte()],
  optimizeDeps: { exclude: ["@3d-dice/dice-box"] },
});
```

```svelte
<script>
  import { diceTray } from "@blackbox/dice-tray";
  import DiceTray from "@blackbox/dice-tray/DiceTray.svelte";
</script>
{#if diceTray.isOpen}<DiceTray />{/if}
```

Regenerate the D100 theme with `python3 scripts/build_d100_theme.py` (needs numpy and Pillow).
