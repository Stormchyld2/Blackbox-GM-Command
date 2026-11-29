/**
 * How the Encounter tracker covers each column of the GM-02 "Encounter record"
 * (one line per participant). A drift test compares these keys with the
 * columns extracted from Blackbox-Protocol, so a new or renamed column in the
 * rules fails the build until the tracker handles it.
 */
export const RECORD_COVERAGE: Record<string, string> = {
  "Participant": "name",
  "D20": "d20 (rolled once per encounter)",
  "IM": "computed from the Initiative stat",
  "Score": "computed: D20 + IM, or the stat in quick mode",
  "Aware / surprised": "aware, surprised",
  "Range band": "band",
  "Main used?": "main",
  "Move used?": "move",
  "Reaction used?": "reaction",
  "Delay / readied": "delaying, after, readied",
  "Current condition / resources": "hp, maxHp, armor, note",
};
