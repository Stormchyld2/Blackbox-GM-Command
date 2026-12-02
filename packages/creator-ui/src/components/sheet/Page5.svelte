<script lang="ts">
  import { IDENTITY_PROMPTS } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import PortraitFrame from "../PortraitFrame.svelte";
  import Ed from "./Ed.svelte";
  import { characters } from "../../lib/creator.svelte";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import SheetTable from "./SheetTable.svelte";

  let { c }: { c: Character } = $props();
  const setD = (k: string) => (v: string) => characters.setDossier(c.id, k, v);
  const setC = (patch: (v: string) => Partial<Character>) => (v: string) => characters.edit(c.id, patch(v));
  const d = $derived(c.dossier);
  const setGoal = (k: "goalsShort" | "goalsLong", i: number) => (v: string) => {
    const lines = goals(k);
    lines[i] = v;
    characters.setSheetTable(c.id, k, lines.map((t) => [t]));
  };
  const goals = (k: "goalsShort" | "goalsLong") => [...(c.sheetTables[k] ?? []).map((r) => r[0]), "", "", "", ""].slice(0, 4);
</script>

<SheetPage title="Character Dossier" n={5}>
  <div class="s6">
    <SheetPanel title="Identity and background">
      <div class="f"><b>Full name:</b><span><Ed value={d.fullName || c.name} save={setD("fullName")} label="Full name" /></span></div>
      <div class="f"><b>Aliases / callsign:</b><span><Ed value={d.aliases ?? ""} save={setD("aliases")} label="aliases" /></span></div>
      <div class="f"><b>Date of birth:</b><span><Ed value={d.dob ?? ""} save={setD("dob")} label="dob" /></span></div>
      <div class="f"><b>Place of birth:</b><span><Ed value={d.pob ?? ""} save={setD("pob")} label="pob" /></span></div>
      <div class="f"><b>Nationality:</b><span><Ed value={d.nationality ?? ""} save={setD("nationality")} label="nationality" /></span></div>
      <div class="f"><b>Current residence:</b><span><Ed value={d.residence ?? ""} save={setD("residence")} label="residence" /></span></div>
      <div class="f"><b>Occupation:</b><span>{c.occupation}</span></div>
      <div class="f"><b>Affiliation / org:</b><span><Ed value={d.affiliation ?? ""} save={setD("affiliation")} label="affiliation" /></span></div>
      <div class="f"><b>Background (summary):</b><span><Ed value={c.concept} save={setC((v) => ({ concept: v }))} label="Background" /></span></div>
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Physical description">
      <div class="phys">
        <div>
          <div class="f"><b>Age:</b><span data-testid="p5-age">{c.startingAge || ""}</span></div>
          <div class="f"><b>Gender:</b><span><Ed value={d.gender ?? ""} save={setD("gender")} label="gender" /></span></div>
          <div class="f"><b>Height:</b><span><Ed value={d.height ?? ""} save={setD("height")} label="height" /></span></div>
          <div class="f"><b>Weight:</b><span><Ed value={d.weight ?? ""} save={setD("weight")} label="weight" /></span></div>
          <div class="f"><b>Build:</b><span><Ed value={d.build ?? ""} save={setD("build")} label="build" /></span></div>
          <div class="f"><b>Hair:</b><span><Ed value={d.hair ?? ""} save={setD("hair")} label="hair" /></span></div>
          <div class="f"><b>Eyes:</b><span><Ed value={d.eyes ?? ""} save={setD("eyes")} label="eyes" /></span></div>
          <div class="f"><b>Distinctive features:</b><span><Ed value={d.features ?? ""} save={setD("features")} label="features" /></span></div>
          <div class="f"><b>Scars / marks / tattoos:</b><span><Ed value={d.marks ?? ""} save={setD("marks")} label="marks" /></span></div>
        </div>
        <PortraitFrame src={c.portrait} width="84px" />
      </div>
    </SheetPanel>
  </div>

  <div class="s6">
    <SheetPanel title="Identity prompts" note="Optional, no mechanical effect">
      <div data-testid="p5-prompts">
        {#each IDENTITY_PROMPTS as p (p.name)}<div class="f"><b>{p.name}:</b><span><Ed value={c.identityPrompts[p.name] ?? ""} save={setC((v) => ({ identityPrompts: { ...c.identityPrompts, [p.name]: v } }))} label={p.name} /></span></div>{/each}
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
      <div class="f"><b>Employer / organization:</b><span><Ed value={d.employer ?? ""} save={setD("employer")} label="employer" /></span></div>
      <div class="f"><b>Faction / group:</b><span><Ed value={d.faction ?? ""} save={setD("faction")} label="faction" /></span></div>
      <div class="f"><b>Government / agency:</b><span><Ed value={d.government ?? ""} save={setD("government")} label="government" /></span></div>
      <div class="f"><b>Military (past / present):</b><span><Ed value={d.military ?? ""} save={setD("military")} label="military" /></span></div>
      <div class="f"><b>Other:</b><span><Ed value={d.otherAffiliation ?? ""} save={setD("otherAffiliation")} label="otherAffiliation" /></span></div>
      {#if c.startingStanding.length}<p class="line" data-testid="ps-standing">Starting faction standing: {c.startingStanding.map((s) => `${s.faction} toward ${s.audience} ${s.value > 0 ? "+" : ""}${s.value}`).join("; ")}.</p>{/if}
    </SheetPanel>
  </div>

  <div class="s4">
    <SheetPanel title="Authorized access">
      <div class="f"><b>Access level:</b><span><Ed value={d.accessLevel ?? ""} save={setD("accessLevel")} label="accessLevel" /></span></div>
      {#if c.access}<p class="line" data-testid="p5-access">{c.access}</p>{/if}
      <div class="f"><b>Systems / facilities:</b><span><Ed value={d.accessSystems ?? ""} save={setD("accessSystems")} label="accessSystems" /></span></div>
      <div class="f"><b>Credentials / clearances:</b><span><Ed value={d.credentials ?? ""} save={setD("credentials")} label="credentials" /></span></div>
    </SheetPanel>
  </div>
  <div class="s4">
    <SheetPanel title="Personal goals">
      <b>Short-term goals</b>
      {#each goals("goalsShort") as g, i (i)}<div class="f"><span class="box"></span><span><Ed value={g} save={setGoal("goalsShort", i)} label="Short-term goal {i + 1}" /></span></div>{/each}
      <b>Long-term goals</b>
      {#each goals("goalsLong") as g, i (i)}<div class="f"><span class="box"></span><span><Ed value={g} save={setGoal("goalsLong", i)} label="Long-term goal {i + 1}" /></span></div>{/each}
    </SheetPanel>
  </div>
  <div class="s4">
    <SheetPanel title="Notes"><div class="lines tall" data-testid="p5-notes"><Ed long value={d.dossierNotes ?? ""} save={setD("dossierNotes")} label="Notes" /></div></SheetPanel>
  </div>
</SheetPage>

<style>
  .phys { display: flex; gap: 8px; align-items: flex-start; }
  .phys > div:first-child { flex: 1; }
  .tall { min-height: 11em; }
  .line { margin: 2px 0; font-size: 10px; }
</style>
