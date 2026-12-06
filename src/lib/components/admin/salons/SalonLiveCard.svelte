<script>
  import { FREE_MAX_PLAYERS } from '#lib/data/proPlans.js';
  import MiniTv from './MiniTv.svelte';
  import { since } from './since.js';

  /** Un salon en cours, dessiné comme sa TV ; en rouge s'il appelle un admin. */
  let { s, selected = false, onOpen } = $props();

  const call = $derived(s.support?.open && s.support.requestedAt ? s.support : null);
  const lastHost = $derived(call?.messages.findLast((m) => m.from === 'host') ?? null);
  const full = $derived(!s.pro && s.players >= FREE_MAX_PLAYERS);
</script>

<article class="salon a-card" class:open={selected} class:call>
  <MiniTv {s} big sos={call ? `Appelle ${since(call.requestedAt)}` : null} onclick={() => onOpen(false)} />

  {#if lastHost}<p class="quote">« {lastHost.text} »</p>{/if}

  <p class="state">
    <span class="dot" class:off={!s.hostConnected}></span>
    {s.hostConnected ? 'Hôte connecté' : 'Hôte déconnecté'}
    · {#if s.hostId}<a href="/admin/users/{s.hostId}">{s.host ?? 'compte hôte'}</a>{:else}sans compte{/if}
    {#if full}<em class="a-tag bad">Plein ({FREE_MAX_PLAYERS})</em>{/if}
    {#if s.limitHits}<em class="a-tag bad">{s.limitHits} refusé{s.limitHits > 1 ? 's' : ''}</em>{/if}
    {#if call?.adminJoined}<em class="a-tag">Admin en ligne</em>{/if}
  </p>
  {#if s.track}<p class="track">Sur la TV : <b>{s.track.artist} · {s.track.title}</b></p>{/if}

  <div class="a-btns">
    <button class="a-btn small" class:primary={call} type="button" onclick={() => onOpen(false)}>{call ? 'Répondre et dépanner' : 'Dépanner'}</button>
    {#if s.track?.id}
      <button class="a-btn small" type="button" onclick={() => onOpen(true)}>Corriger la vidéo</button>
    {/if}
  </div>
</article>

<style>
  .salon { display: grid; align-content: start; gap: 12px; min-width: 0; }
  .salon.open {
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      linear-gradient(170deg, rgba(255, 0, 255, 0.6), rgba(255, 255, 255, 0.05)) border-box;
  }
  .salon.call {
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      linear-gradient(170deg, var(--a-bad), rgba(255, 255, 255, 0.04)) border-box;
  }
  .quote { font-size: 0.95rem; font-weight: 600; overflow-wrap: anywhere; color: var(--a-fg); }
  .state { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.86rem; color: var(--a-muted); }
  .state a { color: var(--a-cyan); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--a-good); }
  .dot.off { background: var(--a-warn); }
  .track { font-size: 0.86rem; color: var(--a-muted); overflow-wrap: anywhere; }
  .track b { color: var(--a-fg); font-weight: 600; }
</style>
