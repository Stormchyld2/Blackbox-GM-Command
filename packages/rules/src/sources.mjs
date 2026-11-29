/**
 * Which canonical tables and lines the GM Screen shows, and where each one
 * comes from in Stormchyld2/Blackbox-Protocol.
 *
 * Nothing in this package is typed in by hand: `npm run extract` reads these
 * selections from a Blackbox-Protocol checkout and writes
 * src/generated/reference.json, and `npm run verify` checks that the JSON
 * still matches the source word for word. To change what the screen shows,
 * edit this file and re-extract. Never edit the generated JSON.
 *
 * Each table names its document, the `## ` heading it sits under, and its
 * position under that heading (0 = first table). Each note is a sentence that
 * must appear in that section of the source (bold markers ignored).
 */

export const SOURCE_REPO = "Stormchyld2/Blackbox-Protocol";

const GM01 = "docs/gm-support/GM-01-DIFFICULTY-AND-CHECKS-REFERENCE.md";
const GM02 = "docs/gm-support/GM-02-COMBAT-AND-ENCOUNTER-REFERENCE.md";
const GM03 = "docs/gm-support/GM-03-INJURY-AND-RECOVERY-REFERENCE.md";
const GM04 = "docs/gm-support/GM-04-STRESS-AND-PSYCHOLOGICAL-PRESSURE-REFERENCE.md";

/** One GM Screen panel (a column of the screen). */
export const PANELS = [
  {
    id: "checks",
    title: "Checks",
    source: GM01,
    sections: [
      {
        id: "before-the-roll",
        title: "Before the roll",
        rule: "R01–R03",
        heading: "Before the roll",
        tables: [],
        lists: [0],
        notes: [],
      },
      {
        id: "difficulty",
        title: "Difficulty ladder",
        rule: "R03",
        heading: "Difficulty ladder (R03)",
        tables: [0],
        notes: [],
      },
      {
        id: "outcome-bands",
        title: "D100 outcome bands",
        rule: "R06",
        heading: "D100 outcome bands (R06)",
        tables: [0],
        notes: [
          "For final target T, after clamp: 01 critical success; rolls 02 through floor(T/5) exceptional; rolls floor(T/5)+1 through floor(T/2) strong; remaining rolls through T standard; rolls above T through 99 failure; 100 critical failure.",
        ],
      },
      {
        id: "assistance",
        title: "Assistance and retry",
        rule: "R02",
        heading: "Assistance and retry (R02)",
        tables: [0],
        notes: [],
      },
      {
        id: "extended",
        title: "Extended tasks",
        rule: "R02",
        heading: "Extended tasks (R02)",
        tables: [0, 1],
        notes: ["GM declares interval, deadline, prerequisites and costs before work."],
      },
      {
        id: "worked-examples",
        title: "Worked examples",
        rule: "R01–R06",
        heading: "Source-checked worked examples",
        tables: [],
        lists: [0],
        notes: [],
      },
      {
        id: "circumstance-d20",
        title: "Circumstance D20 (optional)",
        rule: "R04",
        heading: "Optional independent circumstance D20 (R04)",
        tables: [0],
        notes: [
          "Use only when a separate uncertain consequence matters and its categories are declared before rolling; it never overrides the D100 result.",
        ],
      },
    ],
  },
  {
    id: "combat",
    title: "Combat",
    source: GM02,
    sections: [
      {
        id: "encounter-flow",
        title: "Encounter flow",
        rule: "F12",
        heading: "Encounter flow",
        tables: [0],
        notes: [],
      },
      {
        id: "cover",
        title: "Cover and attack modifiers",
        rule: "F12",
        heading: "Cover and attack modifiers",
        tables: [0],
        notes: [],
      },
      {
        id: "damage",
        title: "Damage (one D20)",
        rule: "F12",
        heading: "Damage: D20 only",
        tables: [0, 1],
        notes: [
          "HP loss = max(0, D20 base + profile + degree − armor).",
          "Armor 0–3 applies once.",
          "Environmental harm normally has no success-degree bonus.",
        ],
      },
      {
        id: "encounter-scaling",
        title: "Encounter scaling (GM advice)",
        rule: "F12",
        heading: "Simple encounter-scaling guidance (GM advice, not rules)",
        tables: [0],
        notes: ["These bands are quick reminders, never encounter restrictions or a challenge-rating formula."],
      },
      {
        id: "fallen-teammate",
        title: "Saving a fallen teammate",
        rule: "F13",
        heading: "Saving a fallen teammate — quick procedure",
        tables: [],
        lists: [0],
        notes: [],
      },
    ],
  },
  {
    id: "injury",
    title: "Injury & dying",
    source: GM03,
    sections: [
      {
        id: "injury-severity",
        title: "Injury from actual HP loss",
        rule: "F13",
        heading: "Injury from actual HP loss",
        tables: [0],
        notes: [
          "Use only the highest applicable injury penalty once on a task; do not duplicate it through attribute impairment.",
        ],
      },
      {
        id: "worked-case",
        title: "Worked case",
        rule: "F13",
        heading: "Worked case",
        tables: [],
        notes: ["A character with recovery index 65, stable and eligible to rest, gains 2 HP after 24 hours."],
      },
      {
        id: "zero-hp",
        title: "At zero HP",
        rule: "F13",
        heading: "At zero HP",
        tables: [0],
        notes: [],
      },
      {
        id: "recovery",
        title: "Recovery",
        rule: "F13",
        heading: "Recovery",
        tables: [0],
        notes: ["Recovery index = floor((2×CON + WIL)/3)."],
      },
      {
        id: "reassessment",
        title: "Injury reassessment",
        rule: "F13",
        heading: "Injury reassessment",
        tables: [0],
        notes: ["These are not automatic cures."],
      },
    ],
  },
  {
    id: "stress",
    title: "Stress",
    source: GM04,
    sections: [
      {
        id: "thresholds",
        title: "Thresholds (set up once)",
        rule: "F14",
        heading: "1. Set up once per character",
        tables: [0],
        notes: ["Resilience P = floor((WIL + CON)/2)."],
      },
      {
        id: "pressure-event",
        title: "Pressure event: one WIL check",
        rule: "F14",
        heading: "2. Meaningful pressure event: one WIL check",
        tables: [0, 1],
        notes: ["Clamp current Stress to 0–100."],
      },
      {
        id: "bands",
        title: "Stress bands",
        rule: "F14",
        heading: "3. Apply the current band",
        tables: [0],
        notes: ["Use the highest applicable band only."],
      },
      {
        id: "major-event",
        title: "Major psychological event (optional)",
        rule: "F14",
        heading: "4. Major psychological event: optional lasting consequence",
        tables: [0],
        notes: [
          "A singular severe event or sustained overwhelmed state may justify a player/GM-agreed persistent fictional condition in addition to the existing Stress score.",
          "It is not automatic at a number and requires no second roll.",
          "Do not stack a second version of an existing stress penalty.",
        ],
      },
      {
        id: "stress-recovery",
        title: "Stress recovery",
        rule: "F14",
        heading: "5. Recovery table",
        tables: [0],
        notes: [],
      },
    ],
  },
];
