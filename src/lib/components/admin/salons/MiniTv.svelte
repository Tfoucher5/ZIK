<script>
  import { phaseLabel } from './phase.js';

  /** Un salon en mini-TV : code, offre, joueurs, étape, avancement. Lien si href, sinon bouton. */
  let { s, href = null, sos = null, big = false, onclick = null } = $props();

  const rounds = $derived(s.rounds ?? s.maxRounds);
  const progress = $derived(
    s.phase === 'gameover' ? 100 : rounds ? Math.round((Math.max(0, s.round - 1) / rounds) * 100) : 0,
  );
  const offer = $derived(s.pro ? (s.proGift ? 'PRO OFFERT' : 'PRO') : 'GRATUIT');
</script>

{#snippet screen()}
  {#if sos}<span class="sos">{sos}</span>{/if}
  <span class="c"><span class="code">{s.code}</span><span>{offer}</span></span>
  <span class="t">{s.players} joueur{s.players > 1 ? 's' : ''}</span>
  <span class="m">{phaseLabel(s)}</span>
  <span class="bar"><i style:width="{progress}%"></i></span>
{/snippet}

{#if href}
  <a class="tv" class:big class:alert={sos} {href}>{@render screen()}</a>
{:else}
  <button type="button" class="tv" class:big class:alert={sos} {onclick}>{@render screen()}</button>
{/if}

<style>
  .tv {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
    width: 100%;
    aspect-ratio: 16 / 9;
    padding: 9px 10px;
    border: 0;
    border-radius: 10px;
    background: var(--a-screen);
    box-shadow: 0 0 0 3px var(--a-bezel), 0 0 0 4px rgba(255, 255, 255, 0.12), 0 20px 40px -18px #000;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .tv:hover { box-shadow: 0 0 0 3px var(--a-bezel), 0 0 0 4px rgba(255, 255, 255, 0.35), 0 20px 40px -18px #000; }
  .tv.alert { box-shadow: 0 0 0 3px #2a0c0c, 0 0 0 4px var(--a-bad), 0 0 30px -4px rgba(248, 113, 113, 0.6); }
  .sos {
    position: absolute;
    top: -10px;
    right: -6px;
    padding: 2px 8px;
    border-radius: 99px;
    background: var(--a-bad);
    color: #2a0606;
    font-family: var(--a-display);
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .c {
    display: flex;
    justify-content: space-between;
    font-family: var(--a-mono);
    font-size: 0.62rem;
    letter-spacing: 0.14em;
    color: var(--a-muted);
  }
  .code { color: var(--a-fg); font-weight: 700; }
  .t {
    font-family: var(--a-display);
    font-size: 1.25rem;
    font-weight: 900;
    line-height: 0.9;
    text-transform: uppercase;
  }
  .m { overflow: hidden; font-size: 0.72rem; color: var(--a-muted); text-overflow: ellipsis; white-space: nowrap; }
  .bar { display: block; height: 3px; overflow: hidden; border-radius: 2px; background: rgba(255, 255, 255, 0.1); }
  .bar i { display: block; height: 100%; background: var(--a-grad); }
  .big { padding: 12px 14px; border-radius: 12px; }
  .big .c { font-size: 0.7rem; }
  .big .t { font-size: clamp(1.8rem, 8vw, 2.4rem); }
  .big .m { font-size: 0.85rem; white-space: normal; }
  .big .sos { top: -11px; padding: 3px 10px; font-size: 0.8rem; }
  .big .bar { height: 4px; }
</style>
