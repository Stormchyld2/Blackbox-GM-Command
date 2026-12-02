<script lang="ts">
  import { fundsLeftCents, fundsTotal, gearSpend } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import Ed from "./Ed.svelte";
  import { characters } from "../../lib/creator.svelte";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import SheetTable from "./SheetTable.svelte";

  let { c }: { c: Character } = $props();
  const setD = (k: string) => (v: string) => characters.setDossier(c.id, k, v);
  const setC = (patch: (v: string) => Partial<Character>) => (v: string) => characters.edit(c.id, patch(v));
  const total = $derived(fundsTotal(c.startingFunds));
  const spent = $derived(gearSpend(c.extraItems));
  const left = $derived(fundsLeftCents(c.startingFunds, c.extraItems) / 100);
  const bank = $derived(Math.max(0, left - c.cash));
  const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const bp = $derived(c.setting === "BP");
</script>

<SheetPage title="Finances & Resources" n={4}>
  <div class="s12 top">
    <div class="f"><b>Character name:</b><span><Ed value={c.name} save={setC((v) => ({ name: v }))} label="Character name" /></span></div>
    <div class="f"><b>Player:</b><span><Ed value={c.player} save={setC((v) => ({ player: v }))} label="Player" /></span></div>
  </div>

  <div class="s12">
    <SheetPanel title="Financial summary" note={bp ? "Cash and bank are the starting funds, split by the player" : "No new starting grant outside Blackbox Protocol"}>
      <div class="sum">
        <div class="f"><b>Starting funds:</b><span data-testid="p4-total">{bp ? money(total) : ""}</span></div>
        <div class="f"><b>Spent on added gear:</b><span data-testid="p4-spent">{bp ? money(spent / 100) : ""}</span></div>
        <div class="f"><b>Cash (on hand):</b><span data-testid="p4-cash">{bp ? money(c.cash) : ""}</span></div>
        <div class="f"><b>Bank account(s):</b><span data-testid="p4-bank">{bp ? money(bank) : ""}</span></div>
        <div class="f"><b>Net worth (est.):</b><span><Ed value={c.dossier.netWorth ?? ""} save={setD("netWorth")} label="Net worth" /></span></div>
      </div>
    </SheetPanel>
  </div>
  <div class="s6"><SheetPanel title="Income"><SheetTable {c} name="income" /></SheetPanel></div>
  <div class="s6"><SheetPanel title="Expenses"><SheetTable {c} name="expenses" /></SheetPanel></div>
  <div class="s7"><SheetPanel title="Debts and obligations"><SheetTable {c} name="debts" /></SheetPanel></div>
  <div class="s5"><SheetPanel title="Accounts and services"><SheetTable {c} name="accounts" /></SheetPanel></div>
  <div class="s6"><SheetPanel title="Property and assets"><SheetTable {c} name="property" /></SheetPanel></div>
  <div class="s6"><SheetPanel title="Vehicles and transport"><SheetTable {c} name="vehicles" /></SheetPanel></div>
  <div class="s6"><SheetPanel title="Resources and stores"><SheetTable {c} name="resources" /></SheetPanel></div>
  <div class="s6"><SheetPanel title="Contacts and financial relations"><SheetTable {c} name="financeContacts" /></SheetPanel></div>
</SheetPage>

<style>
  .top { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f6f6f4; padding: 3px 8px; border-radius: 4px; }
  .sum { display: grid; grid-template-columns: 1fr 1fr; column-gap: 14px; }
</style>
