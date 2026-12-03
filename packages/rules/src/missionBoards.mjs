/**
 * Mission boards (notes/MISSION-BOARDS.md): ten sample missions per era. Core and Signal Lost boards are owner-approved;
 * the Dead Zone board is still proposed, so every Dead Zone entry carries status "proposed" and tools must not treat it as
 * approved. Rewards are described in kind: no amounts exist in the source and none are added here.
 */
export const MISSION_BOARDS_SOURCE = "notes/MISSION-BOARDS.md";
const ERAS = [
  { heading: "## Blackbox Protocol era", era: "core", prefix: "B" },
  { heading: "## Signal Lost", era: "signal-lost", prefix: "S" },
  { heading: "## Dead Zone", era: "dead-zone", prefix: "D" },
];

export function buildMissionBoards(markdown) {
  const lines = markdown.split(/\r?\n/);
  const approved = {
    core: /Core and Signal Lost mission boards approved/i.test(markdown),
    "signal-lost": /Core and Signal Lost mission boards approved/i.test(markdown),
    "dead-zone": !/Dead Zone board remains proposed/i.test(markdown),
  };
  const missions = [];
  for (const { heading, era, prefix } of ERAS) {
    const start = lines.findIndex((l) => l.trim() === heading);
    if (start < 0) throw new Error(`MISSION-BOARDS: heading not found: ${heading}`);
    let count = 0;
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^## /.test(line)) break;
      const m = new RegExp(`^\\|\\s*(${prefix}-\\d\\d)\\s*\\|`).exec(line);
      if (!m) continue;
      // Only the board tables have seven cells; the resolution tables repeat the id with other column counts.
      const c = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((x) => x.trim());
      if (c.length !== 7) continue;
      const [id, where, client, job, stakes, approaches, pay] = c;
      missions.push({ id, era, status: approved[era] ? "approved" : "proposed", where, client, job, stakes, approaches: approaches.split(",").map((a) => a.trim()).filter(Boolean), pay });
      count++;
    }
    if (count !== 10) throw new Error(`MISSION-BOARDS: expected 10 ${era} missions, found ${count}`);
  }
  return missions;
}
