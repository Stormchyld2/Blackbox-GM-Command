/**
 * Edit mode for the printed sheet. The viewer provides this through context; a field on a page
 * (see components/sheet/Ed.svelte) shows plain text normally and a typing box while `on` is true.
 */
export const SHEET_EDIT = Symbol("sheet-edit");

export interface SheetEdit {
  readonly on: boolean;
}
