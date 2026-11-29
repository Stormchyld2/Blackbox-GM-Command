<script lang="ts">
  import { ArrowLeft, ArrowRight } from "lucide-svelte";
  import { ACCENTS, Modal } from "@blackbox/shared-ui";
  import { panel } from "@blackbox/rules";
  import { settings } from "../lib/settings.svelte";

  let { onClose }: { onClose: () => void } = $props();
  const s = $derived(settings.value);
</script>

<Modal title="Settings" {onClose} width="560px">
  <div class="settings" data-testid="settings-dialog">
    <fieldset>
      <legend>Interface accent</legend>
      <p class="help">Colours selected tabs and active controls. The Blackbox logo stays red.</p>
      <div class="swatches">
        {#each ACCENTS as accent (accent.id)}
          <label class="swatch" class:selected={s.accent === accent.id}>
            <input
              type="radio"
              name="accent"
              value={accent.id}
              checked={s.accent === accent.id}
              onchange={() => settings.update({ accent: accent.id })}
              data-testid="accent-{accent.id}"
            />
            <span class="swatch__chip" style:background={accent.swatch}></span>
            <span>{accent.label}</span>
          </label>
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>Reference text</legend>
      <div class="segmented">
        {#each [["normal", "Normal"], ["large", "Large"]] as [value, label] (value)}
          <label class:selected={s.textSize === value}>
            <input
              type="radio"
              name="text-size"
              {value}
              checked={s.textSize === value}
              onchange={() => settings.update({ textSize: value as "normal" | "large" })}
            />
            {label}
          </label>
        {/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>GM Screen layout</legend>
      <p class="help">Show, hide and reorder the reference columns. Saved on this device.</p>
      <ol class="layout">
        {#each s.panels as slot, i (slot.id)}
          <li>
            <label class="check">
              <input
                type="checkbox"
                checked={slot.visible}
                onchange={(e) => settings.setPanelVisible(slot.id, e.currentTarget.checked)}
                data-testid="panel-visible-{slot.id}"
              />
              {panel(slot.id)?.title ?? slot.id}
            </label>
            <span class="layout__move">
              <button
                type="button"
                aria-label="Move {panel(slot.id)?.title} left"
                disabled={i === 0}
                onclick={() => settings.movePanel(slot.id, -1)}
                data-testid="panel-left-{slot.id}"><ArrowLeft size={16} aria-hidden="true" /></button
              >
              <button
                type="button"
                aria-label="Move {panel(slot.id)?.title} right"
                disabled={i === s.panels.length - 1}
                onclick={() => settings.movePanel(slot.id, 1)}
                data-testid="panel-right-{slot.id}"><ArrowRight size={16} aria-hidden="true" /></button
              >
            </span>
          </li>
        {/each}
      </ol>
      <label class="check">
        <input type="checkbox" checked={s.showIndex} onchange={(e) => settings.update({ showIndex: e.currentTarget.checked })} />
        Show the reference index
      </label>
      <label class="check">
        <input type="checkbox" checked={s.showSide} onchange={(e) => settings.update({ showSide: e.currentTarget.checked })} />
        Show the check and notes panel
      </label>
      <div><button type="button" class="link" onclick={() => settings.resetLayout()}>Reset columns to the default order</button></div>
    </fieldset>

    <fieldset>
      <legend>Keyboard</legend>
      <label class="check">
        <input
          type="checkbox"
          checked={s.shortcuts}
          onchange={(e) => settings.update({ shortcuts: e.currentTarget.checked })}
          data-testid="shortcuts-toggle"
        />
        Single-key shortcuts
      </label>
      <p class="help">
        <kbd>D</kbd> dice tray · <kbd>F</kbd> fullscreen · <kbd>[</kbd> index · <kbd>]</kbd> check and notes panel · <kbd>Esc</kbd> closes
        the dice tray or leaves fullscreen. Shortcuts pause while you type in a field.
      </p>
    </fieldset>
  </div>
</Modal>

<style>
  .settings {
    display: grid;
    gap: var(--space-5);
  }
  fieldset {
    display: grid;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: var(--space-1);
    padding: 0 0 4px;
    width: 100%;
    border-bottom: 1px solid var(--color-line);
    font-weight: 700;
  }
  .help {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-2);
  }
  .swatch,
  .segmented label {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    font-size: var(--text-sm);
    cursor: pointer;
  }
  .swatch.selected,
  .segmented label.selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .swatch input,
  .segmented input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .swatch:has(input:focus-visible),
  .segmented label:has(input:focus-visible) {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .swatch__chip {
    width: 16px;
    height: 16px;
    border-radius: 50%;
  }
  .segmented {
    display: flex;
    gap: var(--space-2);
  }
  .layout {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .layout li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px 4px 8px;
    border-bottom: 1px solid var(--color-line-soft);
  }
  .layout__move {
    display: flex;
    gap: 4px;
  }
  .layout__move button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    cursor: pointer;
  }
  .layout__move button:disabled {
    color: var(--color-line);
    cursor: default;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--text-sm);
  }
  .check input {
    width: 16px;
    height: 16px;
    accent-color: var(--accent);
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    font-size: var(--text-sm);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
