/** Which main view is showing. The GM Screen is a full-window mode with no left nav. */
export type View = "campaign" | "gm-screen";

class Nav {
  view = $state<View>("campaign");
  go(view: View) {
    this.view = view;
  }
}
export const nav = new Nav();
