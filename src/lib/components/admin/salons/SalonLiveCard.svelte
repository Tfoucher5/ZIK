<script>
  import { FREE_MAX_PLAYERS } from '#lib/data/proPlans.js';
  import { phaseLabel } from './phase.js';
  import { since } from './since.js';

  /** Un salon en cours, dessiné comme sa TV ; en rouge s'il appelle un admin. */
  let { s, selected = false, onOpen } = $props();

  const call = $derived(s.support?.open && s.support.requestedAt ? s.support : null);
  const lastHost = $derived(call?.messages.findLast((m) => m.from === 'host') ?? null);
  const rounds = $derived(s.rounds ?? s.maxRounds);
  const progress = $derived(
    s.phase === 'gameover' ? 100 : rounds ? Math.round((Math.max(0, s.round - 1) / rounds) * 100) : 0,
  );
  const full = $derived(!s.pro && s.players >= FREE_MAX_PLAYERS);
</script>

<article class="salon" class:open={selected} class:call>
  <button type="button" class="tv" onclick={() => onOpen(false)} aria-label="Ouvrir le salon {s.code}">
    {#if call}<span class="sos">Appelle {since(call.requestedAt)}</span>{/if}
    <span class="top">
      <span class="code">{s.code}</span>
      <span class="offer">{s.pro ? (s.proGift ? 'PRO OFFERT' : 'PRO') : 'GRATUIT'}</span>
    </span>
    <span class="big">{s.players} joueur{s.players > 1 ? 's' : ''}</span>
    <span class="phase">{phaseLabel(s)}</span>
    <span class="bar"><i style:width="{progress}%"></i></span>
  </button>

  {#if lastHost}<p class="quote">« {lastHost.text} »</p>{/if}

  <p class="state">
    <span class="dot" class:off={!s.hostConnected}></span>
    {s.hostConnected ? 'Hôte connecté' : 'Hôte déconnecté'}
    · {#if s.hostId}<a href="/admin/users/{s.hostId}">{s.host ?? 'compte hôte'}</a>{:else}sans compte{/if}
    {#if full}<em class="a-tag bad">Plein ({FREE_MAX_PLAYERS})</em>{/if}
    {#if s.limitHits}<em class="a-tag bad">{s.limitHits} refusé{s.limitHits > 1 ? 's' : ''}</em>{/if}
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
  .salon {
    display: grid;
    align-content: start;
    gap: 12px;
    min-width: 0;
    padding: 16px;
    border: 1px solid transparent;
    border-radius: 22px;
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      var(--a-edge) border-box;
  }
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
  .tv {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
    aspect-ratio: 16 / 9;
    padding: 12px 14px;
    border: 0;
    border-radius: 12px;
    background: radial-gradient(90% 80% at 30% 0%, #1b0a20, #060608 70%);
    box-shadow: 0 0 0 4px #121219, 0 0 0 5px rgba(255, 255, 255, 0.12), 0 24px 50px -22px #000;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .tv:hover { box-shadow: 0 0 0 4px #121219, 0 0 0 5px rgba(255, 255, 255, 0.35), 0 24px 50px -22px #000; }
  .call .tv { box-shadow: 0 0 0 4px #2a0c0c, 0 0 0 5px var(--a-bad), 0 0 34px -4px rgba(248, 113, 113, 0.55); }
  .sos {
    position: absolute;
    top: -11px;
    right: -6px;
    padding: 3px 10px;
    border-radius: 99px;
    background: var(--a-bad);
    color: #2a0606;
    font-family: var(--a-display);
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .top {
    display: flex;
    justify-content: space-between;
    font-family: var(--a-mono);
    font-size: 0.7rem;
    letter-spacing: 0.14em;
    color: var(--a-muted);
  }
  .code { color: var(--a-fg); font-weight: 700; }
  .big {
    font-family: var(--a-display);
    font-size: clamp(1.8rem, 8vw, 2.4rem);
    font-weight: 900;
    line-height: 0.9;
    text-transform: uppercase;
  }
  .phase { font-size: 0.85rem; color: var(--a-muted); }
  .bar { display: block; height: 4px; overflow: hidden; border-radius: 2px; background: rgba(255, 255, 255, 0.1); }
  .bar i { display: block; height: 100%; background: var(--a-grad); }
  .quote { font-size: 0.95rem; font-weight: 600; overflow-wrap: anywhere; color: var(--a-fg); }
  .state { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.86rem; color: var(--a-muted); }
  .state a { color: var(--a-cyan); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--a-good); }
  .dot.off { background: var(--a-warn); }
  .track { font-size: 0.86rem; color: var(--a-muted); overflow-wrap: anywhere; }
  .track b { color: var(--a-fg); font-weight: 600; }
</style>
