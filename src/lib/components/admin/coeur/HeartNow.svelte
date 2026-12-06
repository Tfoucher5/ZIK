<script>
  import { headline, screenChips } from '#lib/shared/admin/heart.js';
  import { ago } from '#lib/shared/admin/stats-utils.js';

  /** Là, maintenant : où en est le salon, ses écrans, l'appel du client. */
  let { h, now } = $props();

  const head = $derived(headline(h, now));
  const chips = $derived(screenChips(h));
  const calling = $derived(h.support?.open && h.support.requestedAt ? h.support : null);
  const said = $derived(calling?.messages?.find((m) => m.from === 'host' && m.at >= calling.requestedAt)?.text ?? null);
</script>

<header class="a-card">
  <p class="top">
    <span class="code">{h.code}</span>{#if h.pro}<em class="a-tag accent">Pro</em>{/if}
    <em class="a-tag good live">en direct · événement n° {h.seq}</em>
  </p>
  <h2>{head.title}</h2>
  <p class="a-muted">{head.sub}</p>
  <p class="chips">
    {#each chips as c (c.label)}<em class="a-tag {c.tone}">{c.label}</em>{/each}
  </p>
  {#if calling}
    <div class="call">
      <em class="a-tag {calling.adminJoined ? 'good' : 'bad'}">{calling.adminJoined ? 'admin dans le chat' : 'appelle un admin'}</em>
      <span>{ago(calling.requestedAt, now)}{said ? ` · « ${said} »` : ''}</span>
      <a class="a-btn" href="/admin/salons?code={h.code}">Répondre dans le dépannage</a>
    </div>
  {/if}
</header>

<style>
  .top { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 0; }
  .live { margin-left: auto; }
  .code { font-family: ui-monospace, monospace; font-size: 1.2rem; letter-spacing: 0.12em; color: var(--a-fg); }
  h2 { margin: 10px 0 6px; font-family: var(--a-display); font-size: 1.6rem; font-weight: 800; text-transform: uppercase; color: var(--a-fg); line-height: 1.05; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0 0; }
  .call { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--a-line); overflow-wrap: anywhere; }
</style>
