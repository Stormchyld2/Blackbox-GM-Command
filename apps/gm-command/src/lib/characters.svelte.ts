import { createCharacterStore } from "@blackbox/sheet-ui";

export { INJURIES, blankCharacter, normalizeCharacter, type Character } from "@blackbox/sheet-ui";

export const CHARACTERS_KEY = "blackbox-gm-command:characters";

/** Character sheets saved on this device, separate from the campaign file. */
export const characters = createCharacterStore(CHARACTERS_KEY);
