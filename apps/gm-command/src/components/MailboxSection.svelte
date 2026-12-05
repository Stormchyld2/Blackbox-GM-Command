<script lang="ts">
  import { toasts } from "../lib/toasts.svelte";
  /**
   * Mailbox, GM side. Messages between player characters are delivered automatically and are not shown here (the GM does
   * not read other people's mail). This page shows mail sent to the GM, lets the GM write as themself, an NPC or an
   * organization, and holds messages for release only when the GM turns that on.
   */
  import { campaign } from "../lib/campaign.svelte";
  import { pcRows } from "../lib/finance.svelte";
  import { composeFromGm, discard, held, holdOn, inbox, release, setHold, storeGmAttachments, TO_PARTY } from "../lib/mail.svelte";
  import { imageUrl } from "../lib/handoutImages";
  import type { MailAttachment } from "@blackbox/engines";

  let { compact = false }: { compact?: boolean } = $props();
  const rows = $derived(pcRows());
  const nameOf = (id: string) => rows.find((r) => r.id === id)?.name || "Unnamed character";
  const toGm = $derived(inbox().slice().reverse());
  const waiting = $derived(held());
  let to = $state(TO_PARTY);
  let npc = $state(false);
  let asName = $state("");
  let subject = $state("");
  let body = $state("");
  let replyTo = $state("");
  let note = $state("");
  let files = $state<File[]>([]);
  let thumbs = $state<Record<string, string>>({});
  const pictures = (list: MailAttachment[]) => list;
  async function look(list: MailAttachment[]) { for (const a of list) if (!thumbs[a.imageId]) { const u = await imageUrl(a.imageId); if (u) thumbs[a.imageId] = u; } }
  $effect(() => { void look([...toGm, ...waiting].flatMap((m) => m.attachments)); });
  async function send() {
    let refs: MailAttachment[] = [];
    if (files.length) {
      const r = await storeGmAttachments(files);
      if ("error" in r) { note = r.error; return; }
      refs = r.refs;
    }
    note = composeFromGm({ to, asName, npc, subject, body, replyTo, attachments: refs });
    if (!note) { subject = ""; body = ""; replyTo = ""; files = []; toasts.success("Message sent"); }
  }
  function reply(m: { id: string; from: string; subject: string }) {
    to = m.from; replyTo = m.id; subject = m.subject.startsWith("Re: ") ? m.subject : `Re: ${m.subject}`;
  }
  const total = $derived(campaign.value.mail.length);
</script>

{#snippet pics(list: MailAttachment[])}
  {#each pictures(list) as a (a.imageId)}
    <figure data-testid="mail-attachment">{#if thumbs[a.imageId]}<img src={thumbs[a.imageId]} alt={a.name} />{/if}<figcaption>{a.name}</figcaption></figure>
  {/each}
{/snippet}

<div class="mb" class:compact data-testid="mailbox-section">
  <section class="card" aria-label="Delivery">
    <h3>Delivery</h3>
    <p class="muted">Messages between characters are delivered straight away. Turn this on if you want to read and release each one first. Era restrictions on communication are yours to apply by hand; the software adds none.</p>
    <label class="chk"><input type="checkbox" data-testid="mail-hold" checked={holdOn()} onchange={(e) => setHold(e.currentTarget.checked)} /> Hold messages between characters for my release</label>
    <small>{total} message{total === 1 ? "" : "s"} stored in this campaign.</small>
  </section>

  {#if waiting.length}
    <section class="card" aria-label="Held" data-testid="mail-held">
      <h3>Held for release ({waiting.length})</h3>
      {#each waiting as m (m.id)}
        <div class="msg" data-testid="mail-held-row">
          <strong>{nameOf(m.from)} to {m.to === TO_PARTY ? "the whole party" : nameOf(m.to)}</strong> <small>day {m.day}</small>
          <div>{m.subject}</div><p>{m.body}</p>
          {@render pics(m.attachments)}
          <button data-testid="mail-release" onclick={() => release(m.id)}>Release</button>
          <button data-testid="mail-discard" onclick={() => discard(m.id)}>Discard</button>
        </div>
      {/each}
    </section>
  {/if}

  <section class="card" aria-label="Inbox" data-testid="mail-inbox">
    <h3>Sent to you ({toGm.length})</h3>
    {#each toGm as m (m.id)}
      <div class="msg" data-testid="mail-inbox-row">
        <strong>{nameOf(m.from)}</strong> <small>day {m.day}</small>
        <div>{m.subject || "(no subject)"}</div><p>{m.body}</p>
        {@render pics(m.attachments)}
        <button data-testid="mail-reply" onclick={() => reply(m)}>Reply</button>
      </div>
    {:else}<p class="muted">Nothing yet.</p>{/each}
  </section>

  <section class="card" aria-label="Write" data-testid="mail-compose">
    <h3>Write a message</h3>
    <label>To
      <select data-testid="mail-to" bind:value={to}>
        <option value={TO_PARTY}>The whole party</option>
        {#each rows as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
      </select>
    </label>
    <label class="chk"><input type="checkbox" data-testid="mail-npc" bind:checked={npc} /> Write as an NPC or organization</label>
    {#if npc}<label>Sender name<input data-testid="mail-as" bind:value={asName} maxlength="80" placeholder="Cindrix Financial" /></label>{/if}
    <label>Subject<input data-testid="mail-subject" bind:value={subject} maxlength="120" /></label>
    <label>Message<textarea data-testid="mail-body" rows="4" bind:value={body} maxlength="4000"></textarea></label>
    <label>Pictures (up to 3)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple data-testid="mail-files" onchange={(e) => { files = [...(e.currentTarget.files ?? [])].slice(0, 3); }} /></label>
    {#if files.length}<small data-testid="mail-files-list">{files.map((f) => f.name).join(", ")}</small>{/if}
    <button data-testid="mail-send" onclick={send}>Send</button>
    {#if note}<p role="status" data-testid="mail-note">{note}</p>{/if}
  </section>
</div>

<style>
  .mb { display: grid; gap: var(--space-3); }
  .card { padding: var(--space-3); background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m, 6px); display: grid; gap: var(--space-2); }
  h3 { margin: 0; font-size: var(--text-base); }
  .muted, small { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
  label { display: grid; gap: 3px; font-size: var(--text-xs); font-weight: 600; color: var(--color-text-muted); }
  label.chk { display: flex; gap: 6px; align-items: center; }
  input:not([type="checkbox"]), select, textarea { padding: 6px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font: inherit; }
  .msg { border-top: 1px solid var(--color-line); padding-top: var(--space-2); display: grid; gap: 4px; }
  figure { margin: 0; } figure img { max-width: 220px; max-height: 160px; border-radius: 4px; display: block; }
  figcaption { font-size: var(--text-xs); color: var(--color-text-muted); }
  .msg p { margin: 0; white-space: pre-wrap; }
  button { justify-self: start; padding: 6px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: transparent; color: var(--color-text); cursor: pointer; font: inherit; }
</style>
