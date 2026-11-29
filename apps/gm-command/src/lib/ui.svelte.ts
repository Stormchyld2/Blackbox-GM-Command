/** Which modal is open. Shared by the main program and the GM Screen. */
import { diceTray } from "@blackbox/dice-tray";
import { modal } from "@blackbox/rules";
import { nav } from "./nav.svelte";
import { settings } from "./settings.svelte";

class Ui {
  searchOpen = $state(false);
  notesOpen = $state(false);
  settingsOpen = $state(false);
  settingsTab = $state("appearance");
  /** Id of the open reference modal (GM-05 to GM-10), or null. */
  referenceId = $state<string | null>(null);

  get anyOpen() {
    return this.searchOpen || this.notesOpen || this.settingsOpen || this.referenceId !== null;
  }

  closeAll() {
    this.searchOpen = this.notesOpen = this.settingsOpen = false;
    this.referenceId = null;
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
