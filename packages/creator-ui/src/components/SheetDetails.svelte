<script lang="ts">
  /**
   * The free-text sheet data (dossier fields and tables) for pages 3 to 5. None of it has a mechanical
   * effect; it only fills the printed sheet. Each group is collapsed until opened.
   */
  import { occupationById } from "@blackbox/engines";
  import { DOSSIER_FIELDS, SHEET_TABLES } from "@blackbox/sheet-ui";
  import { defaultIncomeRow } from "../lib/income";
  import { characters } from "../lib/creator.svelte";

  /** What each block is and where it prints. A field left empty prints as a blank line. */
  const GROUP_HELP: Record<string, string> = {
    Identity: "Who the character is on paper: full name, other names, birth details, nationality and where they live now. Prints in the Identity and background block on the Character Dossier (page 5).",
    "Physical description": "How the character looks: age comes from the Attributes step, the rest is typed here. Prints beside the portrait on the Character Dossier (page 5).",
    "Affiliations and networks": "The organizations, groups and agencies the character belongs or has belonged to. Prints in Affiliations and networks on the Character Dossier (page 5).",
    "Authorized access": "What the character may legitimately enter or use (buildings, systems, records) and the credentials that prove it. It grants no gear or powers. Prints in Authorized access on page 5.",
    Notes: "Free notes for the table. Combat notes print on Equipment & Combat (page 3), equipment notes under the gear list on page 3, and dossier notes on page 5.",
  };
  const TABLE_HELP: Record<string, string> = {
    languages: "Each language the character knows. Rate speaking, reading and writing from 0 (none) to 5 (native-level), and note where the ability comes from. Prints in Languages on page 5.",
    relationships: "Family, friends, rivals and anyone important to the character, with how things stand now. Prints in Relationships on page 5.",
    contacts: "People the character can reach for help or information, and how to reach them. Prints in Contacts on page 5.",
    goalsShort: "Things the character wants soon (in the next few sessions). Prints as the first four lines of Personal goals on page 5.",
    goalsLong: "Bigger aims that take a campaign to reach. Prints as the long-term lines of Personal goals on page 5.",
    ammo: "Ammunition the character carries: caliber, how many magazines or clips, and what it weighs. Prints in Ammunition and loads on page 3.",
    missionGear: "Special kit for a job or mission that is not in the occupation kit, such as a radio, drone or climbing set. Prints on page 3.",
    transport: "Vehicles the character uses in play (seats, cargo, condition). Prints in Vehicles and transport on page 3.",
    income: "Regular money coming in. It starts from your occupation's usual pay band (F18A), a guide to edit. Change or clear it to match the character. Prints in Income on page 4.",
    expenses: "Regular money going out: rent, utilities, food, insurance. Prints in Expenses on page 4.",
    debts: "Money owed and the terms of repayment. Prints in Debts and obligations on page 4.",
    accounts: "Bank accounts, cards, subscriptions and services, with their IDs. Prints in Accounts and services on page 4.",
    property: "Homes, land and other things the character owns, with an estimated value. Prints in Property and assets on page 4.",
    vehicles: "Cars and other vehicles the character owns, with value and state. Prints in Vehicles and transport on page 4.",
    resources: "Stores the character holds, such as fuel, food or trade goods, with quantities. Prints in Resources and stores on page 4.",
    financeContacts: "People and organizations tied to the character's money: banks, employers, clients, creditors. Prints on page 4.",
  };
  const c = $derived(characters.selected);
  const groups = [...new Set(DOSSIER_FIELDS.map((f) => f.group))];
  const tableGroups = ["Dossier", "Equipment", "Finances"] as const;
  const keysFor = (g: string) => Object.entries(SHEET_TABLES).filter(([, s]) => s.group === g).map(([k]) => k);

  /** Rows as stored plus one empty row to type into. */
  const rowsOf = (key: string) => {
    let own = c?.sheetTables[key] ?? [];
    if (key === "income" && c && !own.length) {
      const o = occupationById(c.occupationId);
      const row = o ? defaultIncomeRow(o.name, o.family, c.setting) : null;
      if (row) own = [row];
    }
    return [...own, SHEET_TABLES[key].columns.map(() => "")];
  };
  function setCell(key: string, row: number, col: number, value: string) {
    if (!c) return;
    const rows = rowsOf(key).map((r) => [...r]);
    rows[row][col] = value;
    characters.setSheetTable(c.id, key, rows);
  }
</script>

{#if c}
  <section class="details" data-testid="sheet-details">
    <h3>Sheet details <small>optional, printed on pages 3 to 5</small></h3>
    <p class="help">Everything here is optional and has no effect on the rules. Anything you leave empty prints as a blank line you can fill in by hand. Open a block to see what it is for and where it prints.</p>

    {#each groups as g (g)}
      <details>
        <summary>{g}</summary>
        <p class="help">{GROUP_HELP[g] ?? ""}</p>
        <div class="grid">
          {#each DOSSIER_FIELDS.filter((f) => f.group === g) as f (f.key)}
            <label class:wide={f.long}>{f.label}
              {#if f.long}<textarea rows="3" data-testid={`dossier-${f.key}`} value={c.dossier[f.key] ?? ""} oninput={(e) => characters.setDossier(c.id, f.key, e.currentTarget.value)}></textarea>
              {:else}<input data-testid={`dossier-${f.key}`} value={c.dossier[f.key] ?? ""} oninput={(e) => characters.setDossier(c.id, f.key, e.currentTarget.value)} />{/if}
            </label>
          {/each}
        </div>
      </details>
    {/each}

    {#each tableGroups as g (g)}
      <details>
        <summary>{g === "Dossier" ? "Languages, relationships, contacts, goals" : g === "Equipment" ? "Ammunition, mission gear, vehicles" : "Finances: income, expenses, debts, property, resources"}</summary>
        {#each keysFor(g) as key (key)}
          {@const spec = SHEET_TABLES[key]}
          <h4>{spec.title}</h4>
          <p class="help">{TABLE_HELP[key] ?? ""}</p>
          <div class="scroll">
            <table data-testid={`edit-${key}`}>
              <thead><tr>{#each spec.columns as col (col)}<th>{col}</th>{/each}</tr></thead>
              <tbody>
                {#each rowsOf(key) as r, ri (ri)}
                  <tr>
                    {#each r as cell, ci (ci)}
                      <td>
                        {#if spec.options?.[ci]}
                          <select aria-label={spec.columns[ci]} value={cell} onchange={(e) => setCell(key, ri, ci, e.currentTarget.value)}>
                            <option value="">-</option>
                            {#each spec.options[ci] as o (o)}<option value={o}>{o}</option>{/each}
                          </select>
                        {:else}
                          <input aria-label={spec.columns[ci]} data-testid={`edit-${key}-${ri}-${ci}`} value={cell} onchange={(e) => setCell(key, ri, ci, e.currentTarget.value)} />
                        {/if}
                      </td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/each}
      </details>
    {/each}
  </section>
{/if}

<style>
  .details { display: grid; gap: var(--space-2); }
  h3 { margin: var(--space-2) 0 0; }
  h3 small { font-weight: 400; color: var(--ink-muted); font-size: var(--text-sm); }
  .help { margin: 4px 0 6px; font-size: var(--text-sm); color: var(--ink-muted); }
  h4 { margin: var(--space-2) 0 2px; font-size: var(--text-sm); }
  details { border: 1px solid var(--rule); padding: 6px 8px; }
  summary { cursor: pointer; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-2); margin-top: var(--space-2); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  label.wide { grid-column: 1 / -1; }
  input, textarea, select { padding: 5px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); width: 100%; box-sizing: border-box; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th { text-align: left; padding: 2px 4px; font-size: 11px; }
  td { padding: 1px; }
</style>
