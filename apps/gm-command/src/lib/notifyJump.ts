/** Where a clickable toast takes the GM: the Campaign section (or its GM Screen modal), the maps, or Settings. */
import { nav } from "./nav.svelte";
import { ui } from "./ui.svelte";

export function goSection(id: string) {
  if (nav.view === "gm-screen") ui.openCampaign(id);
  else { nav.campaignSection = id; nav.go("campaign"); }
}
export function goMaps() {
  if (nav.view === "gm-screen") ui.openMaps();
  else nav.go("maps");
}
export const goSettings = (tab: string) => ui.openSettings(tab);
