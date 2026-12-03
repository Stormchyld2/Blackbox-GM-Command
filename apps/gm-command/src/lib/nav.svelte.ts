/** Which main view is showing. The GM Screen is a full-window mode with no left nav. */
export type View = "campaign" | "maps" | "finance" | "market" | "characters" | "creator" | "forms" | "gm-screen";

class Nav {
  view = $state<View>("campaign");
  /** Which Campaign tab section shows ("overview", "npcs", ...). */
  campaignSection = $state("overview");
  go(view: View) {
    this.view = view;
  }
}
export const nav = new Nav();
