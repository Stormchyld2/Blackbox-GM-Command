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

const GM01 = "Resources/GM-Support/GM-01-DIFFICULTY-AND-CHECKS-REFERENCE.md";
const GM02 = "Resources/GM-Support/GM-02-COMBAT-AND-ENCOUNTER-REFERENCE.md";
const GM03 = "Resources/GM-Support/GM-03-INJURY-AND-RECOVERY-REFERENCE.md";
const GM05 = "Resources/GM-Support/GM-05-NPC-QUICK-BUILD-AND-ARCHETYPE-REFERENCE.md";
const GM06 = "Resources/GM-Support/GM-06-INVESTIGATION-AND-EVIDENCE-REFERENCE.md";
const GM07 = "Resources/GM-Support/GM-07-SOCIAL-INTERACTION-REFERENCE.md";
const GM08 = "Resources/GM-Support/GM-08-TRAVEL-AND-EXERTION-REFERENCE.md";
const GM09 = "Resources/GM-Support/GM-09-SURVIVAL-AND-RESOURCES-REFERENCE.md";
const F11 = "Rules/Combat-and-Health/F11-Time-and-Action-Economy.md";
const F17 = "Rules/World-Systems/F17-Equipment-and-Inventory.md";
const F07A = "Rules/Characters/F07A-Personal-Identity-Age-and-Succession.md";
const F20A = "Mechanics/Travel-and-Survival/F20A-Disease-Catalogue.md";
const F10B = "Mechanics/Characters/F10B-Advancement-Checkpoints.md";
const KITS_MD = "World/Equipment-and-Commerce/STARTING-INVENTORIES.md";
const F16 = "Rules/World-Systems/F16-Social-Interaction-and-Reputation.md";
const F23 = "Rules/World-Systems/F23-Factions-and-Organizations.md";
const GM10 = "Resources/GM-Support/GM-10-ECONOMY-SCARCITY-AND-MONTHLY-FINANCES.md";
const GM11 = "Resources/GM-Support/GM-11-RANDOM-TABLES-AND-GENERATORS.md";
const GM12 = "Resources/GM-Support/GM-12-REWARDS-AND-TREASURE-GUIDANCE.md";
const GM13 = "Resources/GM-Support/GM-13-HANDOUTS-AND-PROPS.md";
const GM14 = "Resources/GM-Support/GM-14-FIRST-SESSION-CHECKLIST.md";
const GM15 = "Resources/GM-Support/GM-15-RESOLUTION-DESK-REFERENCE-AND-EXAMPLE-OF-PLAY.md";
const GM16 = "Resources/GM-Support/GM-16-SESSION-ZERO.md";
const GM17 = "Resources/GM-Support/GM-17-OPTIONAL-CIRCUMSTANCES-AND-ACTIVITY-EXAMPLES.md";
const GM18 = "Resources/GM-Support/GM-18-CAMPAIGN-CREATION-AND-CONTINUITY.md";
const GM04 = "Resources/GM-Support/GM-04-STRESS-AND-PSYCHOLOGICAL-PRESSURE-REFERENCE.md";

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
        id: "initiative-roll",
        title: "Initiative roll (D20)",
        rule: "F11 4.1",
        source: F11,
        heading: "4. Encounter action economy",
        tables: [0],
        notes: [
          "Convert it to a modifier on the D20 scale: Initiative modifier IM = floor((Initiative − 50) / 10).",
          "When an encounter begins, every participant (PCs and NPCs alike) rolls one D20 and adds IM; the total is the participant's initiative score.",
          "The die is rolled once per encounter and is not re-rolled each round.",
          "If effective DEX or PER changes (F13/F14 or another rule that changes effective attributes), recompute IM and the score keeps the original die.",
          "Quick option: the GM may skip the roll and use the Initiative stat itself as the score (the former deterministic order); the tie order below still applies.",
          "Ties: higher initiative score, then higher Initiative stat, then higher effective PER; if still tied, those participants act simultaneously: declare together and the GM adjudicates incompatible actions (existing rule).",
        ],
      },
      {
        id: "surprise-round",
        title: "Surprise round",
        rule: "F11 4.2",
        source: F11,
        heading: "4. Encounter action economy",
        tables: [],
        notes: [
          "In round 1 only, a surprised participant loses their main action, movement allowance and reaction.",
          "All participants roll initiative normally, so a surprised participant's score still sets their position from round 2.",
          "This is not an extra round and gives no automatic hit: an attack on a participant with no reaction is an ordinary check (F12).",
          "If every participant is surprised, or none is, there is no surprise effect.",
        ],
      },
      {
        id: "delay-ready",
        title: "Delay and ready",
        rule: "F11 4.3",
        source: F11,
        heading: "4. Encounter action economy",
        tables: [],
        notes: [
          "Delay: at the start of their turn, before using any action, a participant may delay.",
          "If they have not acted by the end of the round, they lose that round's main action and movement; their score is unchanged.",
          "A delaying participant keeps their reaction for the round.",
          "Ready: a participant may spend their main action to ready a response to a stated, perceivable trigger.",
          "If the trigger does not occur before the participant's next turn begins, the readied action expires unused.",
        ],
      },
      {
        id: "joining",
        title: "Joining and leaving mid-encounter",
        rule: "F11 4.4",
        source: F11,
        heading: "4. Encounter action economy",
        tables: [],
        notes: [
          "A participant who joins an encounter already in progress (arrives, becomes aware, is drawn in) rolls initiative when they join: D20 + IM.",
          "A participant who leaves or is removed is dropped from the order; a participant unable to act skips their turn.",
        ],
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
          "Stacked armor (approved 2026-11-30; playtest required): several worn armor pieces add together, capped at 3; subtract the total once per hit.",
          "Environmental harm normally has no success-degree bonus.",
        ],
      },
      {
        id: "weapons-conditions",
        title: "Weapons, range and conditions",
        rule: "F12A, F12B",
        heading: "Weapon, range and condition quick reference (approved 2026-11-30)",
        tables: [0, 1],
        notes: [
          "Full text in F12A and F12B. Class harm: unarmed and improvised Low; knives, hatchets, clubs Moderate; axes, machetes, bows, handguns, SMGs High; rifles, shotguns, support weapons Extreme.",
          "Area effect: roll one D20 once (base + profile); each target one DEX evasion: strong+ none, standard half (round down), failure full; one profile step lower per band from the origin; armor once.",
        ],
      },
      {
        id: "encounter-danger",
        title: "Encounter danger (no challenge rating)",
        rule: "F12A, F12B" ,
        heading: "Encounter danger without a challenge rating (P)",
        tables: [],
        lists: [0],
        notes: [
          "Start with the actual objective, not a required fight. Compare the threatened characters' remaining HP, applicable armor, expected harm profiles, relevant skill targets, available reactions and feasible exits. A specialist tier changes competence, not HP. A group that faces more consequential actions than it can answer is in greater danger even when individual opponents are inexperienced. Use GM-05's existing card and F12/F13 for resolution.",
          "These are descriptions, not ratings, encounter budgets or modifiers. Reassess when circumstances change. Example: an exhausted courier with 3 HP and no applicable armor faces an environmental Moderate hazard. A D20 result of 12 gives 3 + 1 = 4 harm, enough to incapacitate. An uninjured 8-HP character taking the same hit remains at 4 HP. The scene is not automatically safe for the latter; use ordinary F13 severity and recovery. Give both the option to decline exposure.",
          "Judgment-call register (Block 3): (P) qualitative danger labels and preparation questions only. Existing mechanics and NPC profiles unchanged; Core sample NPC decision L11 remains with Jason.",
          "Acceptance: `tests/block3-reference.test.mjs` checks the example. Not playtested; F36 must test whether the advice communicates danger without forcing combat.",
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
        title: "Injury from penetrating harm",
        rule: "F13",
        heading: "Injury from penetrating harm",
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
        notes: ["Use the highest applicable band only, including coincident thresholds."],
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

/**
 * Reference modals (GM-05 to GM-10). Same shape as PANELS; each opens from a
 * toolbar button or Ctrl+number, and can be pinned as a column on the screen.
 * Blank printable forms (NPC card, clue routing, evidence card, route worksheet,
 * resource ledger, market card) are not shown here: they are Block 03.
 */
export const MODALS = [
  {
    id: "npcs",
    title: "NPCs",
    source: GM05,
    sections: [
      { id: "fast-prep", title: "Fast NPC preparation", rule: "F07–F09", heading: "Fast NPC preparation — use existing archetypes", tables: [], lists: [0], notes: [] },
      {
        id: "tiers", title: "Skill tiers", rule: "F07–F09", heading: "Existing tier reference (not a new NPC level system)", tables: [0],
        notes: ["All archetype attributes total 350; tier changes skill effectiveness, not toughness."],
      },
      { id: "archetypes", title: "Archetype index", rule: "NPC-01–12", heading: "Archetype index", tables: [0], notes: [] },
      { id: "derived", title: "Derived stats", rule: "F07–F09", heading: "Derived stats — when a full NPC record is required", tables: [0], notes: [] },
      {
        id: "example", title: "Ready example: security guard", rule: "NPC-03", heading: "Ready example — NPC-03 security guard", tables: [],
        notes: [
          "Use the existing NPC-03 record: STR55 CON55 DEX50 INT40 PER55 WIL50 PRE45; Health11, Stamina52, Resilience52, Initiative52, Movement index53 (walk10m/round), Carry27.5kg, Recovery53. Competent lead Search50; Surveillance, Close Combat, Persuasion and Communications each35. Variable disposition; wants to keep employment and avoid trouble. Armor0–1 only when supplied by actual kit. May negotiate or withdraw. These are existing archetype values, not a newly generated opponent.",
        ],
      },
      {
        id: "boundary", title: "GM boundary", rule: "F11–F14", heading: "Printable NPC card", tables: [],
        notes: [
          "GM boundary: No challenge rating, encounter-level math, automatic aggression or separate NPC progression. Use F11–F14 for actions, harm, conditions and stress. Existing archetypes are a prep aid, not a restriction on character concepts.",
        ],
      },
    ],
  },
  {
    id: "investigation",
    title: "Investigation",
    source: GM06,
    sections: [
      { id: "run", title: "Run an investigation", rule: "F15", heading: "Run an investigation", tables: [0], notes: [] },
      {
        id: "routing", title: "Clue routing", rule: "F15", heading: "Clue routing table", tables: [],
        notes: [
          "Example (from F15): A meeting is supported by a witness, a receipt and an independent public record. Missing one route must not eliminate all access to the conclusion.",
        ],
      },
      {
        id: "loop", title: "Session loop", rule: "F15", heading: "Evidence card", tables: [],
        notes: [
          "Session loop: question → feasible method → obvious facts → optional uncertain-detail check → elapsed time → evidence/hypothesis update. Standard uses clue cards; Advanced adds custody/competing hypotheses; Simulation may record more detail. Do not expose GM-only truth in player handouts.",
        ],
      },
    ],
  },
  {
    id: "social",
    title: "Social",
    source: GM07,
    sections: [
      { id: "adjudicate", title: "Adjudicate social scenes", rule: "F16", heading: "Adjudicate social scenes", tables: [0], notes: [] },
      {
        id: "standing", title: "NPC attitude and faction standing", rule: "F16, F23", heading: "NPC attitude and faction standing (−10 to +10)", tables: [0], columnsOnly: { 0: [0, 1] },
        notes: [
          "Start at 0. Move ±1 minor, ±2 significant, ±3 major, only on an evidenced event; clamp at −10/+10. Always name the audience, place or topic. A band is a cue, not a modifier; optional: Supportive or Hostile may justify one R03 step (+10 or −10).",
          "Attitude changes only when supported by actual events and GM adjudication; not automatically per successful roll.",
        ],
      },
      {
        id: "distinct", title: "Keep these distinct", rule: "F16", heading: "Keep these distinct", tables: [0],
        notes: [
          "Example (F16): A former official may retain expertise and local goodwill after collapse but does not automatically retain lawful authority in a different settlement.",
        ],
      },
      {
        id: "social-boundary", title: "GM boundary", rule: "F16", heading: "NPC social card", tables: [],
        notes: [
          "No universal morality score or global faction score, mind control, or automatic persuasion success against an impossible concession. F23 owns faction mechanics; F18 owns debts and economic obligations; F24 owns wider world propagation.",
        ],
      },
    ],
  },
  {
    id: "travel",
    title: "Travel & exertion",
    source: GM08,
    sections: [
      { id: "resolution", title: "Travel resolution", rule: "F19", heading: "Travel resolution", tables: [0, 1], notes: [
        "Combat movement is not travel speed. For a mobile character, movement index M=floor((STR+DEX+CON)/3), and level unobstructed 6-second movement allowance is max(1,floor(M/5)) metres. Do not multiply this into an approved daily overland travel rate.",
      ] },
      {
        id: "route", title: "Detours and calibration", rule: "F19", heading: "Route worksheet", tables: [],
        notes: [
          "Example (F19): A closed bridge forces a detour. Record revised route, time and consumption; do not require a roll when the closure is already established. A meaningful uncertain hazard uses the normal check.",
          "Calibration flag: Speeds and exertion costs (approved by Jason 2026-11-30, playtest required) are in `F19B-Travel-Speed-and-Exertion-Calibration.md` (foot 4 km/h, terrain and pace tables, 8-hour day). Weather/exposure harm and fuel consumption still come from approved source records or GM scenario declarations.",
        ],
      },
    ],
  },
  {
    id: "survival",
    title: "Survival & resources",
    source: GM09,
    sections: [
      {
        id: "baseline", title: "Daily baseline (approved)", rule: "F20", heading: "Daily baseline (approved)", tables: [0],
        notes: [
          "GM declares altered demand before the interval when fictional conditions justify it (e.g. heat/exertion or cold/inadequate shelter). A unit is an abstract game ration, not a physical medical standard. Do not infer that a retail package equals one ration unit.",
        ],
      },
      {
        id: "ledger", title: "Resource ledger rules", rule: "F17, F20–F22", heading: "Daily GM resource ledger", tables: [],
        notes: [
          "Count inventory once: ownership in F17, consumption in F20, production/repair in F21–F22. Identify finite, renewable, recoverable, manufacturable and environmental sources. No automatic replenishment.",
        ],
      },
      {
        id: "deprivation", title: "Deprivation (approved, playtest required)", rule: "§7.3", heading: "Deprivation quick reference — approved, playtest required", tables: [0],
        notes: [
          "Use the following thresholds in all modes; Standard uses integer half-day ticks (two ticks per shortage day); Advanced/Simulation use fractional counters.",
          "GM boundary: Use existing injury, stress and environmental harm rules where applicable. No independent dehydration death clock or real-world treatment claims.",
        ],
      },
    ],
  },
  {
    id: "economy",
    title: "Economy",
    source: GM10,
    sections: [
      {
        id: "funds", title: "Starting funds (Core 2026)", rule: "F18", heading: "Starting funds (contemporary US baseline, 2026)", tables: [0],
        notes: ["Example: $400 physical cash + $2,100 bank = $2,500 total."],
      },
      {
        id: "monthly", title: "Monthly accounting", rule: "F18", heading: "Once-per-month accounting", tables: [1],
        notes: [
          "Remainder = net income − lifestyle − significant debt payments. Ordinary recurring purchases are covered by lifestyle; track exceptional purchases separately. Income stops or changes when the source does.",
        ],
      },
      {
        id: "scarcity", title: "Scarcity and access", rule: "F18", heading: "Scarcity and access (F18)", tables: [0],
        notes: [
          "Multipliers are GM market guidance, not a global era-wide price change. Confirm stock, accepted tender, access and agreement before transactions. In Signal Lost, currency works only where accepted. In Dead Zone, barter, labor and local accounting are defaults; no universal exchange rate. Record both sides of barter.",
        ],
      },
      {
        id: "means", title: "Means alternative", rule: "F18", heading: "Optional Means alternative (never combine with cash accounting)", tables: [0],
        notes: [
          "Below Means: routine; at Means: roughly once monthly without strain; above Means: needs arrangement, savings, credit or sale. Means changes with documented events, not minor purchases. Choose Means or currency, never both for the same character.",
        ],
      },
    ],
  },
  {
    id: "factions",
    title: "Factions & standing",
    source: F16,
    sections: [
      { id: "bands", title: "Standing bands (−10 to +10)", rule: "F16", heading: "Standing (numeric)", tables: [0], notes: [] },
      {
        id: "moving", title: "Moving and scoping standing", rule: "F16", heading: "Standing (numeric)", tables: [],
        notes: [
          "Moving it. Only an evidenced event moves standing, with GM adjudication: ±1 minor, ±2 significant, ±3 major, clamped to −10/+10. No automatic shift per successful roll; one event moves it once. Use the F23 minor/significant/major tiers so a clock and a standing change line up.",
          "Scope. Each entry names audience, place or topic, source, date and whether it is verified or rumor. The same faction may hold different standings toward different audiences, places or topics. A number with no audience is invalid.",
          "Use. A band is a GM cue, not a script: it never forces hostility, cooperation or a roll outcome, and it adds no modifier by default. Optional: Supportive or Hostile may justify one R03 step (+10 or −10) as the single distinct situational modifier on a social check; never stack more.",
        ],
      },
      {
        id: "clocks", title: "Standing and clocks (F23)", rule: "F23", source: F23, heading: "Standing", tables: [],
        notes: [
          "Faction-to-faction standing uses the same scale and is GM-only unless observable.",
          "Link to clocks. A completed clock that visibly helps or harms an audience is an evidenced event for that audience's standing, at the tier the clock used (4 minor, 6 significant, 8 and 12 major). Standing never advances or completes a clock and never replaces its prerequisites.",
        ],
      },
    ],
  },
  {
    id: "random",
    title: "Random tables",
    source: GM11,
    sections: [
      { id: "use", title: "How to use", rule: "GM-11", heading: "How to use", tables: [], lists: [0], notes: [] },
      { id: "rt-01", title: "RT-01 Scene complication", rule: "GM-11", heading: "RT-01 — Scene complication", tables: [0], notes: ["Roll when a scene needs a wrinkle that costs time, position or comfort but not the path (use with R04 or on its own)."] },
      { id: "rt-02", title: "RT-02 NPC demeanor", rule: "GM-11", heading: "RT-02 — NPC demeanor", tables: [0], notes: ["How an NPC presents on first meeting. Not a script; the F16 standing band still guides the response."] },
      { id: "rt-03", title: "RT-03 NPC want", rule: "GM-11", heading: "RT-03 — NPC want", tables: [0], notes: ["What an NPC cares about in this scene (F16, F23)."] },
      { id: "rt-04", title: "RT-04 Rumor or lead", rule: "GM-11", heading: "RT-04 — Rumor or lead", tables: [0], notes: ["A rumor the characters might hear. The GM decides whether it is true, false or half true, and records it in F16 (rumor versus verified)."] },
      { id: "rt-05", title: "RT-05 Travel event", rule: "GM-11", heading: "RT-05 — Travel event", tables: [0], notes: ["Roll for a notable event on a journey segment (F19). Does not replace hazards the GM already declared."] },
      { id: "rt-06", title: "RT-06 Weather", rule: "GM-11", heading: "RT-06 — Weather", tables: [0], notes: ["Roll for a day's weather in a temperate setting; the GM adjusts for season and region (F19, H-04 to H-06)."] },
      { id: "rt-07", title: "RT-07 Settlement trouble", rule: "GM-11", heading: "RT-07 — Settlement trouble", tables: [0], notes: ["A problem a community is facing (F22, F24). Use as a clock seed."] },
      { id: "rt-08", title: "RT-08 Found cache", rule: "GM-11", heading: "RT-08 — Found cache", tables: [0], notes: ["What a search turns up (category only; the GM picks the item from the catalogues, F17, F20)."] },
      { id: "rt-09", title: "RT-09 Mission twist", rule: "GM-11", heading: "RT-09 — Mission twist", tables: [0], notes: ["A change that complicates a job without ending it (F26)."] },
      { id: "rt-10", title: "RT-10 Hazard picker", rule: "GM-11", heading: "RT-10 — Hazard picker", tables: [0], notes: ["Roll D20 for H-01 to H-20 in `World/Setting/HAZARDS-AND-ANIMALS.md`; use H-21 (disease) or H-22 (darkness) by choice. Warn first (a clue, a sign) as the hazards file requires."] },
      {
        id: "generators", title: "Quick generators", rule: "GM-11", heading: "Quick generators", tables: [],
        notes: [
          "NPC in three rolls. RT-02 demeanor, RT-03 want, then pick a role from the NPC archetypes",
          "A small mission. RT-03 for the client's want, RT-09 for the twist, RT-07 or RT-04 for the setting.",
          "A journey. RT-06 for the day's weather, RT-05 for the event, RT-10 if the route has a hazard the GM wants to warn about.",
        ],
      },
    ],
  },
  {
    id: "rewards",
    title: "Rewards",
    source: GM12,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-12",
        heading: "GM-12 — Rewards and Treasure Guidance",
        tables: [],
        notes: [
          "Status: Proposed GM guidance. Companion to F10 (advancement), F17 (equipment), F18 (economics), F22, F23, F24 and F26, and to GM-10 (finances). Amounts are Proposed and use the approved F18A Modest monthly lifestyle cost ($2,600) as the reference, rather than starting funds. Existing ratios are retained; this is flexible fictional compensation guidance. Marking. (P) marks a new number or judgment call; the register at the end lists them.",
        ],
      },
      {
        id: "principles",
        title: "Principles",
        rule: "GM-12",
        heading: "1. Principles",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "kinds-of-reward",
        title: "Kinds of reward",
        rule: "GM-12",
        heading: "2. Kinds of reward",
        tables: [0],
        notes: [
        ],
      },
      {
        id: "sizes",
        title: "Sizes",
        rule: "GM-12",
        heading: "3. Sizes (P)",
        tables: [0],
        notes: [
          "Funds per character for a job, as a share of the F18A $2,600 Modest monthly lifestyle reference (P). The fee also scales with risk, time and the client's means; use this as a range, not a price list.",
          "Goods. Convert by value at the setting's scarcity (GM-10: ×1, ×2 to 5, ×5 to 20). A moderate fee in a scarce setting is a few days of supplies for the group, not a bag of cash.",
          "Equipment and assets. Price them from the catalogues and treat them like funds. One notable item per major job is plenty. A rare or unique item needs a reason it exists and a reason the characters do not already own it.",
          "Standing. A job well done is a minor or significant event (±1 or ±2). A major event (±3) should reshape what the audience will do for the characters. Standing is never a payment that is spent; it is a record of goodwill (F16).",
        ],
      },
      {
        id: "learning-as-a-reward",
        title: "Learning as a reward",
        rule: "GM-12",
        heading: "4. Learning as a reward",
        tables: [0],
        notes: [
          "Advancement is by hours of qualifying learning and assessment (F10, TRAINING-PROGRESSION-REVISION). A reward may be an opportunity to train, not progress itself:",
          "None of these adds hours or levels by itself. The character still does the qualifying hours and passes the assessment.",
        ],
      },
      {
        id: "planning-a-job-s-reward",
        title: "Planning a job's reward",
        rule: "GM-12",
        heading: "5. Planning a job's reward",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "searches-and-finds",
        title: "Searches and finds",
        rule: "GM-12",
        heading: "6. Searches and finds",
        tables: [],
        notes: [
          "For loose finds (RT-08 in GM-11), the GM picks the item from the catalogues, not from a loot list. A found item has an owner, a condition (F17 wear) and sometimes a trace of who left it. Do not let a find replace the need to buy, repair or craft in the long run; a cache is a windfall, not an income.",
        ],
      },
      {
        id: "judgment-call-register",
        title: "Judgment-call register",
        rule: "GM-12",
        heading: "7. Judgment-call register",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
    ],
  },
  {
    id: "handouts",
    title: "Handouts & props",
    source: GM13,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-13",
        heading: "GM-13 — Scenario Handouts and Props",
        tables: [],
        notes: [
          "Status: Proposed GM aid; no new mechanics. Companion to F15 (clue routes), F26 (adventure design), `Development/ZERO-DAY-BRIEF.md` and GM-11. It says how to make and use handouts and props, gives fill-in templates, and supplies the first complete kit: the Zero Day handouts the brief calls for. All names and documents are fictional. Nothing here changes a rule.",
          "The Zero Day kit is written to match the approved brief and the Calder County setting (`World/Setting/REGIONS-AND-SETTLEMENTS.md`: Fenwick is the county seat). Dates are in the default year 2026. If the manuscript revises the plot, update the handouts to match.",
        ],
      },
      {
        id: "principles",
        title: "Principles",
        rule: "GM-13",
        heading: "1. Principles",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "a-handout-record",
        title: "A handout record",
        rule: "GM-13",
        heading: "2. A handout record",
        tables: [0],
        notes: [
          "Each handout has this header, kept in the GM's notes (not on the page):",
        ],
      },
      {
        id: "templates",
        title: "Templates",
        rule: "GM-13",
        heading: "3. Templates",
        tables: [],
        code: [0, 1, 2],
        notes: [],
      },
      {
        id: "the-zero-day-kit",
        title: "The Zero Day kit",
        rule: "GM-13",
        heading: "4. The Zero Day kit",
        tables: [],
        notes: [
          "Seven handouts, matching the brief's list. Clue routes refer to the brief: C1 (the alert was a fault, not an attack), C2 (the technician found real faults and left on purpose), C3 (the contractor falsified inspections and a bigger failure is coming).",
        ],
      },
      {
        id: "h-1-alert-log-excerpt-player-facing-c1-r",
        title: "H-1 Alert log excerpt (player-facing) — C1 route A",
        rule: "GM-13",
        heading: "H-1 Alert log excerpt (player-facing) — C1 route A",
        tables: [],
        quotes: [0],
        notes: [
          "Found at the county emergency operations center.",
          "Reliability: accurate. The \"scheduled test\" source and the queue replay point to an old message re-queued by a fault, not an outside attack.",
        ],
      },
      {
        id: "h-2-inspection-records-player-facing-c3-",
        title: "H-2 Inspection records (player-facing) — C3 route A",
        rule: "GM-13",
        heading: "H-2 Inspection records (player-facing) — C3 route A",
        tables: [],
        quotes: [0],
        notes: [
          "Found at the contractor depot or in the technician's papers (a copy).",
          "Reliability: accurate as a copy. The inspection is dated while the site was closed.",
        ],
      },
      {
        id: "h-3-technician-s-notes-player-facing-c2-",
        title: "H-3 Technician's notes (player-facing) — C2 route A",
        rule: "GM-13",
        heading: "H-3 Technician's notes (player-facing) — C2 route A",
        tables: [],
        quotes: [0],
        notes: [
          "Found in the technician's workspace or home.",
          "Reliability: the technician's own view, accurate in facts, personal in tone.",
        ],
      },
      {
        id: "h-4-parts-invoice-sheet-player-facing-c3",
        title: "H-4 Parts invoice sheet (player-facing) — C3 route B",
        rule: "GM-13",
        heading: "H-4 Parts invoice sheet (player-facing) — C3 route B",
        tables: [],
        quotes: [0],
        notes: [
          "Found at the depot or in the junior employee's possession.",
          "Reliability: accurate as a record; the missing receipts are the point.",
        ],
      },
      {
        id: "h-5-email-printouts-two-pages-player-fac",
        title: "H-5 Email printouts, two pages (player-facing) — C1 route C and a pressure thread",
        rule: "GM-13",
        heading: "H-5 Email printouts, two pages (player-facing) — C1 route C and a pressure thread",
        tables: [],
        quotes: [0, 1],
        notes: [
          "Found at the depot or on a recovered computer.",
          "Reliability: accurate; the second email shows motive, not a crime.",
        ],
      },
      {
        id: "h-6-county-map-player-facing",
        title: "H-6 County map (player-facing)",
        rule: "GM-13",
        heading: "H-6 County map (player-facing)",
        tables: [],
        notes: [
          "A simple map of Calder County: Fenwick (county seat), the emergency operations center, the Hilltop 1 radio site on the ridge road, the contractor's regional depot on the rail spur, the technician's home on the north side, and a county road marked closed Feb 27 – Mar 9. Hand over a sketch or a printed outline; the players mark it themselves.",
        ],
      },
      {
        id: "h-7-timeline-board-player-facing-blank",
        title: "H-7 Timeline board (player-facing, blank)",
        rule: "GM-13",
        heading: "H-7 Timeline board (player-facing, blank)",
        tables: [],
        notes: [
          "Use the template in section 3. Rows pre-labeled with the three dates (11 Mar evening, 12 Mar morning, 3 Mar) as prompts but empty of facts.",
        ],
      },
      {
        id: "clue-coverage-check",
        title: "Clue coverage check",
        rule: "GM-13",
        heading: "5. Clue coverage check",
        tables: [0],
        notes: [
          "Every conclusion has at least two independent routes in play, as the brief requires. If a handout is lost, the interview and location routes remain.",
        ],
      },
      {
        id: "using-handouts-at-the-table",
        title: "Using handouts at the table",
        rule: "GM-13",
        heading: "6. Using handouts at the table",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "judgment-call-register",
        title: "Judgment-call register",
        rule: "GM-13",
        heading: "7. Judgment-call register",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
    ],
  },
  {
    id: "first-session",
    title: "First session",
    source: GM14,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-14",
        heading: "GM-14 — First-Session Checklist",
        tables: [],
        notes: [
          "Printable single-page aid, Phase 02 deliverable 1 (PHASE-02-GM-TOOLKIT-SPECIFICATION). Status: Proposed. It reproduces no rules and adds no mechanic: each line points to the rule that owns it. Tick the box or fill the blank. Use it after Session Zero (CANON-AND-SESSION-ZERO) and before the first dice.",
        ],
      },
      {
        id: "campaign-frame",
        title: "Campaign frame",
        rule: "GM-14",
        heading: "1. Campaign frame",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "party",
        title: "Party",
        rule: "GM-14",
        heading: "2. Party",
        tables: [],
        lists: [0],
        notes: [
          "Check against canonical creation (F07); do not rebuild the sheet here.",
        ],
      },
      {
        id: "opening-situation",
        title: "Opening situation",
        rule: "GM-14",
        heading: "3. Opening situation",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "gm-readiness",
        title: "GM readiness",
        rule: "GM-14",
        heading: "4. GM readiness",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "session-close",
        title: "Session close",
        rule: "GM-14",
        heading: "5. Session close",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
    ],
  },
  {
    id: "desk",
    title: "Resolution desk",
    source: GM15,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-15",
        heading: "GM-15 — Resolution Desk Reference, Worked Examples and an Example of Play",
        tables: [],
        notes: [
          "Printable aid, Phase 02 deliverable 2 plus the worked examples and example of play the benchmark found missing. Status: Proposed. Every number below is computed from the approved rules (R01 to R06, F11, F11A, F12, F12A, F13, F14); the only new material is the example's story. It cites its sources, adds no mechanic and uses no real person or event.",
        ],
      },
      {
        id: "desk-reference-one-task-in-six-steps",
        title: "Desk reference: one task in six steps",
        rule: "GM-15",
        heading: "1. Desk reference: one task in six steps",
        tables: [0],
        notes: [
          "Success degrees at target T: critical 01; exceptional 02 to floor(T/5); strong up to floor(T/2) (for T of 5 or more); standard up to T. For T = 50: critical 01, exceptional 02 to 10, strong 11 to 25, standard 26 to 50.",
        ],
      },
      {
        id: "six-worked-examples",
        title: "Six worked examples",
        rule: "GM-15",
        heading: "2. Six worked examples",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "an-example-of-play",
        title: "An example of play",
        rule: "GM-15",
        heading: "3. An example of play",
        tables: [],
        notes: [
          "Setting: contemporary, Standard mode, Tense tone, Standard lethality. The party is one character for clarity.",
          "The character. Mara Osei, a private investigator. STR 40, CON 45, DEX 55, INT 65, PER 60, WIL 45, PRE 40 (350 total). Derived: Health max floor((40+45)/10) = 8; Stamina floor((45+45)/2) = 45; Resilience floor((45+45)/2) = 45; Initiative floor((55+60)/2) = 57, so IM = floor((57−50)/10) = 0. Skills: Search 55 (PER 60 base 30 plus 25), Research 52 (base 32 plus 20), Firearms 37 (base 27 plus 10), Persuasion 35 (base 20 plus 15).",
          "The brief. A client says a warehouse owner skimmed funds. Mara wants proof. Three approaches: search the warehouse office, trace the shell company, or talk to a clerk.",
          "Scene one: the office. Mara searches the office by lamplight, standard difficulty, Search target 55. The player rolls 31: a standard success (standard is 28 to 55). She finds a ledger page. Nothing was gated behind a roll (F15); the roll decides how much she notes about the second drawer too.",
          "Scene two: the records. Tracing the shell company at the county office is challenging (−10): Research 52 − 10 = 42. The player rolls 67: failure. The clue is still reachable (the clerk route), but the failure costs the afternoon: time passes (F11). No retry on the same route unless something changes (R02); she changes route and speaks with a clerk. Persuasion 35, the clerk wary (−10), target 25; roll 14 (at 25: exceptional 02 to 05, strong 06 to 12, standard 13 to 25, so 14 is a standard success). The clerk shares the name of a courier.",
          "Scene three: the shot. Back at the warehouse a man fires through a door. The GM calls a pressure event, intensity 10 (F14A moderate): one WIL check, target 45, roll 52: failure, so Mara gains the full 10 stress. Her bands: composed below ceil(45/2) = 23, so she is still composed.",
          "Initiative. Mara rolls D20 12 plus IM 0 = 12. The gunman, Initiative 50 (IM 0), rolls 9. Mara acts first (F11).",
          "Attack. Mara takes a main action: aim (F11A, +10 to her next ranged attack). Next round she fires: Firearms 37 + 10 = 47 (aim), near range +0 for a handgun, standard difficulty. She rolls 18; target 47: exceptional 02 to 09, strong 10 to 23, standard 24 to 47, so 18 is strong (+1). The gunman has no defense: he is surprised by the aimed shot, and the GM rules he has not declared a reaction. Harm: D20 14 gives base 3; handgun profile High (+2); strong degree (+1); armor 1 (a heavy jacket). Loss = max(0, 3 + 2 + 1 − 1) = 5.",
          "Consequence. The gunman has Health 7 and drops to 2. A post-protection loss of 5 is severe (4 to 6): −20 to his tasks. He drops the weapon and surrenders. Mara spends a main action to disarm and search him: no roll, the situation does not call for one.",
          "Close. The GM records changed world facts (the warehouse owner is now wary), Mara's stress of 10, one handgun round used, the afternoon lost and the faction standing of the owner's firm toward Mara (−2, a significant event, F23). The session ends with the ledger page and a courier's name as two hooks.",
        ],
      },
      {
        id: "judgment-call-register",
        title: "Judgment-call register",
        rule: "GM-15",
        heading: "4. Judgment-call register",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
    ],
  },
  {
    id: "session-zero",
    title: "Session zero",
    source: GM16,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-16",
        heading: "GM-16 — Session Zero procedure and printable worksheet",
        tables: [],
        notes: [
          "Status: Proposed, playtest required. The approved questions and campaign agreement are owned by Rules/CANON-AND-SESSION-ZERO.md; this aid preserves them verbatim. F03 owns agency, F28 and F28B own modes and dials.",
        ],
      },
      {
        id: "gm-handbook-procedure",
        title: "GM Handbook procedure",
        rule: "GM-16",
        heading: "GM Handbook procedure (P)",
        tables: [],
        notes: [
          "Invite everyone to describe the campaign they want before preparing characters. Use the worksheet below to record shared decisions, not individual private disclosures. If preferences differ, discuss an alternative or leave the choice open rather than treating silence as consent. Content boundaries override tone and genre options. Explain that software is optional, and distinguish Session Zero (planning, no play) from a playable prequel or opening adventure.",
          "Agree the campaign's frame and objectives first; then discuss expectations, character links, resources, continuity, logistics and rules options. Read back the campaign agreement and record unresolved questions separately. Confirm the table's method for revisiting decisions. Before opening play, use GM-14 to check character and scenario readiness. At later sessions revise the agreement by consent; record house-rule changes under F27, without silently altering official rules.",
        ],
      },
      {
        id: "printable-worksheet-one-page-layout-sour",
        title: "Printable worksheet — one-page layout source",
        rule: "GM-16",
        heading: "Printable worksheet — one-page layout source",
        tables: [0],
        notes: [
          "Print this section alone; use the reverse or a separate sheet if longer notes are needed. Print layout is not yet verified.",
          "Campaign agreement",
          "Era/date: __________ Place: __________",
          "Tone: __________ Lethality (F28B): __________",
          "Modes/modules: __________ Resource tier: __________",
          "Boundaries and agreed safety tools: __________",
          "Objectives: __________ House rules: __________",
          "Open questions / revisit: __________",
        ],
      },
      {
        id: "judgment-call-register",
        title: "Judgment-call register",
        rule: "GM-16",
        heading: "Judgment-call register",
        tables: [],
        lists: [0],
        notes: [
        ],
      },
      {
        id: "continuity-reference-block-4",
        title: "Continuity reference (Block 4)",
        rule: "GM-16",
        heading: "Continuity reference (Block 4)",
        tables: [],
        notes: [
          "When discussing the existing Character continuity question, consult F07A's proposed retirement, death and successor options and F28B's approved lethality dial. Record the selected options in the existing campaign agreement. No new question, compulsory variant or rule is added.",
        ],
      },
    ],
  },
  {
    id: "circumstances",
    title: "Optional circumstances",
    source: GM17,
    sections: [
      {
        id: "gm-17-optional-circumstances-and-everyda",
        title: "GM-17 — Optional circumstances and everyday activities",
        rule: "GM-17",
        heading: "GM-17 — Optional circumstances and everyday activities",
        tables: [0],
        notes: [
          "Status: approved scope, proposed publication guidance. Block 7.1. R04 owns the optional D20: declare independent uncertainty before D100; 1–3 major complication, 4–7 minor complication, 8–17 neutral, 18–20 opportunity. Do not roll for every check or for routine activity. Do not replace D100 outcomes, add automatic injury or award progress twice. A failed check with an opportunity offers a new route, not retroactive success.",
          "Before using a row, state exactly what outcome is feasible in this scene; do not force the printed examples. No consequence is automatic if impossible in the fiction. F11 records actual delay, F17 actual stock, F16 permission, F22 service and F24 relevant events. Avoid charging a cost already included in the primary check.",
          "Worked example: Research target 60, D100 45 standard success; D20 5 minor complication means a declared short wait for the record copy. The finding remains established. At target 60 the joint probability of success and minor complication is 60% × 20% = 12%. A failed D100 80 with D20 19 may reveal an alternative accessible source, not award the original finding. Essential clue routes remain F15. F28B may omit the optional die entirely.",
          "Quick activity procedure: ask intent; decide whether routine, impossible or uncertain; choose existing governing rule; declare time, cost and consequence; apply existing dice only as needed; record outcome. For downtime see F10A; for premises F22A; for other activity structures F19D. F36 checks whether the die adds meaningful independent uncertainty without slowing scenes. No new calibration.",
        ],
      },
    ],
  },
  {
    id: "campaign-creation",
    title: "Campaign creation",
    source: GM18,
    sections: [
      {
        id: "status",
        title: "Status",
        rule: "GM-18",
        heading: "GM-18 — Campaign creation and continuity",
        tables: [],
        notes: [
          "Status: Owner-approved GM guidance (2026-12-01); reference scenarios passed; production and human playtest gates remain; F11, F16, F23, F24 and F26 remain authoritative. Restored Stage 1 campaign guidance and optional starting-rank table alongside the later approved continuity rulings (2026-12-03). No new dice, skill or mandatory objective.",
        ],
      },
      {
        id: "quick-start",
        title: "Quick start",
        rule: "GM-18",
        heading: "Quick start",
        tables: [],
        notes: [
          "Choose era, date, location, premise, boundaries and characters; record accessible opportunities, relevant NPCs and any due world events. Start play even when no mission is selected.",
        ],
      },
      {
        id: "guided-creation",
        title: "Guided campaign creation: ten steps",
        rule: "GM-18",
        heading: "Guided Campaign Creation — ten steps",
        tables: [0],
        notes: [
          "A playable prequel is play with recorded consequences; Session Zero is agreement, not a source of free training, assets or history changes. Neither is required.",
        ],
      },
      {
        id: "organizational-authority-f16-f23",
        title: "Organizational authority (F16/F23)",
        rule: "GM-18",
        heading: "Organizational authority (F16/F23)",
        tables: [],
        notes: [
          "Record issuer, holder, organization, appointment/rank, scope, jurisdiction, validity, restrictions and delegation source. A routine feasible authorized instruction needs no roll. Uncertain cooperation uses the applicable existing F16 skill and R01–R03; impossible or unauthorized concessions are not unlocked by a roll. Players retain control of their characters; refusal is a choice, with only evidenced and GM-adjudicated consequences. No automatic standing penalty, bonus or resource transfer. NPCs have independent capabilities and motivations. Conflicting instructions pause the affected task pending GM adjudication of scope, issuer and validity. Delegation cannot exceed the delegator's scope or validity; succession, revocation and temporary authority are dated records. F17 owns assets and access; F18 obligations; F23 organization membership; F16 standing. Rank alone is not authority outside scope. Applies equally to civilian, military, corporate and other organizations.",
        ],
      },
      {
        id: "concurrent-activities-f11-1-3-5-8",
        title: "Concurrent activities (F11 §§1–3,5–8)",
        rule: "GM-18",
        heading: "Concurrent activities (F11 §§1–3,5–8)",
        tables: [],
        notes: [
          "Use one authoritative clock. Record each actor, intent, start, expected end, exclusive/passive classification, prerequisites, reservations, status, actual end and credited progress. Advance only with GM authorization to the earliest meaningful boundary (completion, interruption, scheduled event or chosen pause); resolve simultaneous events together, without automatic priority. Events at the current instant resolve before further advance. An earlier-finishing actor may declare new work immediately. Reject incompatible overlapping commitments and over-capacity reservations. Passive processes may overlap only with feasible resources/supervision; no active learning credit for passive time. Interrupt affected actors only; preserve eligible actual progress, release reservations, resume with a new interval after checking prerequisites. No retroactive action based on future information. Domain owners determine credit, consumption, recovery and outcomes; do not round each fraction to an hour. F24 event and outcome IDs prevent replay. Encounter intervals are elapsed once, not per participant; unrelated activities continue if feasible.",
          "Example: 08:00 research (2h), employment (6h), shopping (1h), training (4h). Boundaries 09:00, 10:00, 12:00, 14:00. At 09:00 shopper can declare another activity. 13 actor-hours are not 13 campaign hours. At 10:00 an event interrupts only the affected characters. No automatic training award.",
        ],
      },
      {
        id: "session-continuity",
        title: "Session continuity",
        rule: "GM-18",
        heading: "Session continuity",
        tables: [],
        notes: [
          "Review current clock, unresolved commitments, character state, world events, assets and visibility. Record outcomes with source IDs; review F10 eligibility and F24 consequences, then save. Do not require closure of optional threads.",
        ],
      },
      {
        id: "worksheets-printable-layout-sources",
        title: "Worksheets (printable layout sources)",
        rule: "GM-18",
        heading: "Worksheets (printable layout sources)",
        tables: [],
        notes: [
          "Campaign setup: era/date | premise | location | boundaries/options | characters | opportunities | obligations | due events.",
          "Authority: ID | organization | issuer | holder | role | scope | jurisdiction | valid from/to | restrictions | delegation source | revoked | visibility.",
          "Activity: ID | actor | intent | exclusive/passive | start | expected end | actual end | prerequisites | reservation | progress | status | outcome ID.",
          "Boundary: instant | due event IDs | affected actors | GM ruling | resource/credit references | next instant.",
          "Session close: session ID | clock | unresolved activities | evidence/outcomes | advancement review | world changes | next opportunities.",
        ],
      },
    ],
  },
];

const F07B = "Mechanics/Characters/F07.2-F07.12-Character-Creation-Requirements.md";
const NOTES = "Development/DESIGN-NOTES.md";
const COMPETENCIES_SOURCE_PATH = "Mechanics/Characters/SKILL-NOTES.md";

/**
 * Engine inputs for the character sheet. Same shape as MODALS, but never shown
 * on the GM Screen: the engines read these tables and notes, so no creation
 * rule or skill mapping is typed into the code.
 */
export const DATA = [
  {
    id: "resolve",
    title: "Resolve module (optional, F28A, Proposed)",
    source: "Rules/Optional-and-Configuration/F28A-Hero-Resource-and-Shared-Resolve.md",
    sections: [
      { id: "pool", title: "The pool", rule: "F28A section 5.1", heading: "5.1 The pool", tables: [], lists: [0],
        notes: ["Each player character has **Resolve** (a whole number, 0 to 3).", "At the start of each session, a character holding less than **2** Resolve is raised to **2**.", "The maximum held is **3**."] },
    ],
  },
  {
    id: "identity",
    title: "Personal identity prompts (optional, F07A)",
    source: F07A,
    sections: [
      { id: "aging", title: "Long-campaign aging review", rule: "F07A section 2.3", heading: "2.3 Optional: long-campaign aging review (P)", tables: [], lists: [],
        notes: ["Once for every **ten full in-world years** that pass, a character aged **50 or older** may **move up to 5 attribute points from STR, CON or DEX to INT, PER, WIL or PRE** (or the reverse, at the player's choice).", "no attribute drops below 1 or rises above the attribute ceiling"] },
      { id: "age", title: "Starting age bands", rule: "F07A section 2.4", heading: "2.4 Starting age bands (standard, approved by Jason 2026-12-01)", tables: [0], lists: [],
        notes: ["the player records the character's starting age and may make one age trade for that band. The total stays 350, every attribute stays within 15 to 80", "The player may take less than the maximum or none."] },
      { id: "prompts", title: "Prompts", rule: "F07A section 1", heading: "1. Personal identity prompts (optional)", tables: [0], lists: [], notes: [] },
    ],
  },
  {
    id: "conditions",
    title: "Illness effects (conditions a character can have)",
    source: F20A,
    sections: [
      { id: "effects", title: "Effects", rule: "F20A section 2", heading: "2. Effects (P)", tables: [0], lists: [], notes: [] },
    ],
  },
  {
    id: "character",
    title: "Character creation data",
    source: F07B,
    sections: [
      {
        id: "creation", title: "Creation rules", rule: "F07.2", heading: "Canonical reconciliation — controlling implementation references", tables: [], lists: [0],
        notes: [
          "Attributes: STR, CON, DEX, INT, PER, WIL, PRE. Start each at 30, distribute 140 additional points, reclaim up to 15 per attribute at 1:1. Final total exactly 350, each 15–80.",
          "Natural ceiling 100 after creation.",
          "General skills: 30 canonical skills; base floor(underlying governing attribute/2).",
          "Personal general pool 100, maximum 20 per skill; underlying creation cap 85.",
        ],
      },
      {
        id: "skills", title: "Skills and governing attributes", rule: "F09", source: NOTES,
        heading: "Transitional Skill Deficit System — delegated extension to 1.7", tables: [0], lists: [],
        notes: ["Governing attribute mapping is a delegated working recommendation."],
      },
    ],
  },
  {
    id: "ccdd",
    title: "Competency capacity data",
    source: NOTES,
    sections: [
      {
        id: "slots", title: "Competency CDR, slots and thresholds", rule: "CCDD-12",
        heading: "CCDD — Career and Competency Development System (2026-11-24)", tables: [0, 1], lists: [],
        notes: [
          "S(E): base active slots 2,3,4.",
          "R(E): career retraining project limit 1,1,2 (provisional).",
          "K(CDR)=largest extra-slot value whose threshold<=CDR.",
          "Capacity=S(E)+K.",
          "Career retraining projects are a subset of active projects, not extra slots (implementation clarification); active total<=capacity and active career retraining<=R(E).",
        ],
      },
    ],
  },
  {
    id: "training",
    title: "Training hours and credit modes",
    source: COMPETENCIES_SOURCE_PATH,
    sections: [
      {
        id: "hours", title: "Training hours by complexity and level", rule: "Training progression revision 2026-11-26",
        heading: "Approved training progression and active days (2026-11-26)", tables: [0], lists: [],
        notes: [
          "Credit per actual qualifying hour: independent or structured study 1.00×; supervised practical 1.25×; documented relevant field application including independent practice 1.50×; qualified mentored practical with feedback 1.75×; exceptional preapproved intensive supervised learning 2.00×.",
          "Modes never stack; overlapping hours cannot be double-booked or credited to multiple projects.",
          "The 2.00× mode requires qualified supervision, appropriate resources, measurable objectives, evidence and GM approval.",
          "Paused projects and failed assessments retain earned credit; failed assessments require corrective practice.",
          "Hours allow an assessment attempt, not proficiency or legal authority.",
          "**There is no global character-CDR eligibility threshold for competency advancement.**",
        ],
      },
    ],
  },
  {
    id: "advancement",
    title: "Advancement checkpoints (F10B, Proposed)",
    source: F10B,
    sections: [
      {
        id: "checkpoints", title: "Three checkpoints", rule: "F10B section 1 (F10 sections 1 and 2)",
        heading: "1. Three checkpoints", tables: [0], lists: [],
        notes: ["Each mark still needs its own distinct activity; the same hours or the same scene never earn two marks (F10 section 5)."],
      },
      {
        id: "skill", title: "Skill checkpoint roll", rule: "F10B section 2 (restated from F10 section 1)",
        heading: "2. Skill checkpoint roll (restated from F10)", tables: [], lists: [],
        notes: [
          "A result **strictly above** it succeeds. A skill at 99 needs no roll.",
          "On success roll D20 for the increase: 1-5 gives +1, 6-10 gives +2, 11-15 gives +3, 16-20 gives +4. The skill cannot pass 99.",
          "On failure the mark is spent. No modifiers apply, and competency bonuses are not part of the roll.",
        ],
      },
      {
        id: "attribute", title: "Attribute advancement", rule: "F10B section 3 (F10 section 2)",
        heading: "3. Attribute advancement", tables: [], lists: [],
        notes: [
          "The record shows **at least 20 active hours** of that work in the period",
          "D100 strictly above the attribute's current underlying value gives +1, ceiling 100.",
          "A failed check uses up that month's attribute checkpoint.",
        ],
      },
      {
        id: "order", title: "Order at a close", rule: "F10B section 4 (approved 2026-12-01)",
        heading: "4. Order at a close (approved 2026-12-01)", tables: [], lists: [],
        notes: [
          "Skill marks, oldest first, each against the value left by the previous one.",
          "Because the attribute check comes after the skill checks, an attribute rise at this close never changes the targets of marks being resolved at the same close.",
        ],
      },
      {
        id: "records", title: "Ledger records", rule: "F10B section 5",
        heading: "5. Records for the shared development ledger", tables: [0], lists: [],
        notes: ["A program should refuse an entry with a missing field, and should compute the result rather than accept it typed in."],
      },
    ],
  },
  {
    id: "equipment",
    title: "Starting equipment and resources data",
    source: KITS_MD,
    sections: [
      { id: "kit-rules", title: "Starting kit rules", rule: "F07.8, DESIGN-NOTES 2.6", heading: "Rules this implements (DESIGN-NOTES 2.6, unchanged)", tables: [], lists: [0], notes: [] },
      {
        id: "load", title: "Capability and load", rule: "F17", source: F17,
        heading: "Capability and load", tables: [], lists: [],
        notes: [
          "Reference carrying load STR×0.5 kg using effective STR; not hard maximum.",
          "Convert the derived carrying reference to pounds for comparison: STR×0.5×2.2046226218 lb (approximately STR×1.10231 lb).",
          "Proposed provisional load bands ratio <=1 normal, >1 burdened, >1.5 heavily burdened; GM checks feasibility, F19 owns travel effect.",
          "Zero reference with positive load requires adjudication, no division by zero.",
        ],
      },
      {
        id: "funds", title: "Starting funds", rule: "DESIGN-NOTES 7", source: NOTES,
        heading: "7. Equipment, economy and survival", tables: [], lists: [],
        notes: [
          "In the contemporary 2026 US baseline, every character begins with $2,500 total accessible funds.",
          "The player allocates this between physical cash and bank deposits.",
          "In Signal Lost and Dead Zone there is no automatic new $2,500 grant; only surviving resources and access persist.",
        ],
      },
    ],
  },
  {
    id: "initiative",
    title: "Initiative and encounter record data",
    source: F11,
    sections: [
      {
        id: "roll", title: "Initiative modifier", rule: "F11 4.1", heading: "4. Encounter action economy", tables: [0], lists: [],
        notes: ["Convert it to a modifier on the D20 scale: Initiative modifier IM = floor((Initiative − 50) / 10)."],
      },
      {
        id: "record", title: "Encounter record", rule: "GM-02", source: GM02,
        heading: "Encounter record (one line per participant)", tables: [0], lists: [], notes: [],
      },
    ],
  },
];

/** The 352 occupation entries (setting, family, suggested primary general allocation). */
export const OCCUPATIONS_SOURCE = "Mechanics/Characters/OCCUPATION-PACKAGES.md";
/** The 550 named competencies (ID, governing skill, complexity). */
export const COMPETENCIES_SOURCE = "Mechanics/Characters/SKILL-NOTES.md";
/** Equipment catalogue (145 items) and proposed starting kits (352 occupations). */
export const EQUIPMENT_SOURCE = "World/Equipment-and-Commerce/EQUIPMENT-CATALOGUE.md";
export const KITS_SOURCE = "World/Equipment-and-Commerce/STARTING-INVENTORIES.json";
/** Pregenerated characters (ten sheets). */
export const PREGENS_SOURCE = "World/Characters/PREGENERATED-CHARACTERS.md";
