<script lang="ts">
  import { IDENTITY_PROMPTS } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import PortraitFrame from "../PortraitFrame.svelte";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import SheetTable from "./SheetTable.svelte";

  let { c }: { c: Character } = $props();
  const d = $derived(c.dossier);
  const goals = (k: "goalsShort" | "goalsLong") => [...(c.sheetTables[k] ?? []).map((r) => r[0]), "", "", "", ""].slice(0, 4);
</script>

<SheetPage title="Character Dossier" n={5}>
  <div class="s6">
    <SheetPanel title="Identity and background">
      <div class="f"><b>Full name:</b><span>{d.fullName || c.name}</span></div>
      <div class="f"><b>Aliases / callsign:</b><span>{d.aliases ?? ""}</span></div>
      <div class="f"><b>Date of birth:</b><span>{d.dob ?? ""}</span></div>
      <div class="f"><b>Place of birth:</b><span>{d.pob ?? ""}</span></div>
      <div class="f"><b>Nationality:</b><span>{d.nationality ?? ""}</span></div>
      <div class="f"><b>Current residence:</b><span>{d.residence ?? ""}</span></div>
      <div class="f"><b>Occupation:</b><span>{c.occupation}</span></div>
      <div class="f"><b>Affiliation / org:</b><span>{d.affiliation ?? ""}</span></div>
      <div class="f"><b>Background (summary):</b><span>{c.concept}</span></div>
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Physical description">
      <div class="phys">
        <div>
          <div class="f"><b>Age:</b><span data-testid="p5-age">{c.startingAge || ""}</span></div>
          <div class="f"><b>Gender:</b><span>{d.gender ?? ""}</span></div>
          <div class="f"><b>Height:</b><span>{d.height ?? ""}</span></div>
          <div class="f"><b>Weight:</b><span>{d.weight ?? ""}</span></div>
          <div class="f"><b>Build:</b><span>{d.build ?? ""}</span></div>
          <div class="f"><b>Hair:</b><span>{d.hair ?? ""}</span></div>
          <div class="f"><b>Eyes:</b><span>{d.eyes ?? ""}</span></div>
          <div class="f"><b>Distinctive features:</b><span>{d.features ?? ""}</span></div>
          <div class="f"><b>Scars / marks / tattoos:</b><span>{d.marks ?? ""}</span></div>
        </div>
        <PortraitFrame src={c.portrait} width="84px" />
      </div>
    </SheetPanel>
  </div>

  <div class="s6">
    <SheetPanel title="Identity prompts" note="Optional, no mechanical effect">
      <div data-testid="p5-prompts">
        {#each IDENTITY_PROMPTS as p (p.name)}<div class="f"><b>{p.name}:</b><span>{c.identityPrompts[p.name] ?? ""}</span></div>{/each}
      </div>
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Languages" note="Speaking, reading, writing 0 to 5"><SheetTable {c} name="languages" /></SheetPanel>
  </div>

  <div class="s6">
    <SheetPanel title="Background and history"><div class="lines tall" data-testid="p5-background">{c.background}</div></SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Relationships"><SheetTable {c} name="relationships" /></SheetPanel>
  </div>

  <div class="s6">
    <SheetPanel title="Contacts">
      {#if c.contact}<p class="line" data-testid="p5-contact">{c.contact}</p>{/if}
      <SheetTable {c} name="contacts" />
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Affiliations and networks">
      <div class="f"><b>Employer / organization:</b><span>{d.employer ?? ""}</span></div>
      <div class="f"><b>Faction / group:</b><span>{d.faction ?? ""}</span></div>
      <div class="f"><b>Government / agency:</b><span>{d.government ?? ""}</span></div>
      <div class="f"><b>Military (past / present):</b><span>{d.military ?? ""}</span></div>
      <div class="f"><b>Other:</b><span>{d.otherAffiliation ?? ""}</span></div>
      {#if c.startingStanding.length}<p class="line" data-testid="ps-standing">Starting faction standing: {c.startingStanding.map((s) => `${s.faction} toward ${s.audience} ${s.value > 0 ? "+" : ""}${s.value}`).join("; ")}.</p>{/if}
    </SheetPanel>
  </div>

  <div class="s4">
    <SheetPanel title="Authorized access">
      <div class="f"><b>Access level:</b><span>{d.accessLevel ?? ""}</span></div>
      {#if c.access}<p class="line" data-testid="p5-access">{c.access}</p>{/if}
      <div class="f"><b>Systems / facilities:</b><span>{d.accessSystems ?? ""}</span></div>
      <div class="f"><b>Credentials / clearances:</b><span>{d.credentials ?? ""}</span></div>
    </SheetPanel>
  </div>
  <div class="s4">
    <SheetPanel title="Personal goals">
      <b>Short-term goals</b>
      {#each goals("goalsShort") as g, i (i)}<div class="f"><span class="box"></span><span>{g}</span></div>{/each}
      <b>Long-term goals</b>
      {#each goals("goalsLong") as g, i (i)}<div class="f"><span class="box"></span><span>{g}</span></div>{/each}
    </SheetPanel>
  </div>
  <div class="s4">
    <SheetPanel title="Notes"><div class="lines tall" data-testid="p5-notes">{d.dossierNotes ?? ""}</div></SheetPanel>
  </div>
</SheetPage>

<style>
  .phys { display: flex; gap: 8px; align-items: flex-start; }
  .phys > div:first-child { flex: 1; }
  .tall { min-height: 11em; }
  .line { margin: 2px 0; font-size: 10px; }
</style>
