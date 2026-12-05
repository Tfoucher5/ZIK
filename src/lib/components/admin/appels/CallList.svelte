<script>
  import { callState } from '#lib/shared/admin/dossier.js';
  import { clock } from '#lib/shared/admin/stats-utils.js';

  /** Liste des appels, rangés en « À traiter », « Répondus », « Classés ». */
  let { calls, selId } = $props();

  const TABS = [
    ['a_traiter', 'À traiter'],
    ['repondus', 'Répondus'],
    ['classes', 'Classés'],
  ];
  const rows = $derived(calls.map((c) => ({ ...c, state: callState(c) })));
  const selTab = $derived(rows.find((c) => c.id === selId)?.state.tab);
  let tab = $state(null);
  const current = $derived(tab ?? selTab ?? 'a_traiter');
  const shown = $derived(rows.filter((c) => c.state.tab === current));
  const day = (ms) =>
    new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'Europe/Paris' });
</script>

<div class="a-chips" role="group" aria-label="Appels">
  {#each TABS as [k, label] (k)}
    {@const n = rows.filter((c) => c.state.tab === k).length}
    <button class="a-chip" aria-pressed={current === k} onclick={() => (tab = k)}>
      {label}{#if n}<b>{n}</b>{/if}
    </button>
  {/each}
</div>

{#if shown.length}
  <ul class="a-list">
    {#each shown as c (c.id)}
      <li>
        <a class="a-row call" class:on={c.id === selId} href="?id={c.id}" aria-current={c.id === selId ? 'true' : undefined}>
          <span class="a-row-main">
            <span class="a-row-title code">{c.code}{#if c.pro} <em class="a-tag accent">Pro</em>{/if}</span>
            <span class="a-row-sub">{day(c.requestedAt)} {clock(c.requestedAt)}{c.message ? ` · « ${c.message} »` : ''}</span>
          </span>
          <em class="a-tag {c.state.tone}">{c.state.label}</em>
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <p class="a-card a-empty">{current === 'a_traiter' ? 'Aucun appel sans réponse.' : 'Aucun appel ici.'}</p>
{/if}

<style>
  .call { align-items: flex-start; }
  .call.on { border-color: var(--a-accent); background: var(--a-accent-soft); }
  .code { font-family: ui-monospace, monospace; letter-spacing: 0.08em; }
  .a-row-sub { overflow-wrap: anywhere; }
</style>
