/** Which modal is open. Shared by the main program and the GM Screen. */
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { modal } from "@blackbox/rules";
import { nav } from "./nav.svelte";
import { pinId } from "./sections";
import { settings } from "./settings.svelte";

class Ui {
  searchOpen = $state(false);
  notesOpen = $state(false);
  castOpen = $state(false);
  mapsOpen = $state(false);
  settingsOpen = $state(false);
  settingsTab = $state("appearance");
  /** Id of the open reference modal (GM-05 to GM-10), or null. */
  referenceId = $state<string | null>(null);
  /** Id of the open campaign section modal (npcs, clues, ...), or null. */
  campaignId = $state<string | null>(null);

  get anyOpen() {
    return this.searchOpen || this.notesOpen || this.castOpen || this.mapsOpen || this.settingsOpen || this.referenceId !== null || this.campaignId !== null;
  }

  closeAll() {
    this.searchOpen = this.notesOpen = this.settingsOpen = this.castOpen = this.mapsOpen = false;
    this.referenceId = null;
    this.campaignId = null;
  }

  private only() {
    diceTray.close();
    this.closeAll();
  }
  openSearch() {
    this.only();
    this.searchOpen = true;
  }
  openNotes() {
    this.only();
    this.notesOpen = true;
  }
  openCast() {
    this.only();
    this.castOpen = true;
  }
  openMaps() {
    this.only();
    this.mapsOpen = true;
  }
  openSettings(tab = "appearance") {
    this.only();
    this.settingsTab = tab;
    this.settingsOpen = true;
  }
  openReference(id: string) {
    // Pinned on the GM Screen: go to the column instead of opening a second copy.
    if (nav.view === "gm-screen" && settings.isPinned(id)) {
      const first = modal(id)?.sections[0]?.id;
      if (first) {
        this.only();
        void import("./jump").then((m) => m.jumpTo(id, first));
        return;
      }
    }
    this.only();
    this.referenceId = id;
  }
  openCampaign(id: string) {
    // Pinned on the GM Screen: go to the column instead of opening a second copy.
    if (nav.view === "gm-screen" && settings.isPinned(pinId(id))) {
      this.only();
      void tick().then(() => document.querySelector(`[data-testid="panel-c-${id}"]`)?.scrollIntoView?.({ inline: "nearest", block: "nearest" }));
      return;
    }
    this.only();
    this.campaignId = id;
  }
  openDice() {
    if (diceTray.isOpen) return;
    this.closeAll();
    diceTray.open("expanded");
  }
  toggleDice() {
    if (diceTray.isOpen) diceTray.close();
    else this.openDice();
  }
}
export const ui = new Ui();
