<script>
  import { scoreLabel, duration } from '#lib/shared/admin/soundDesk.js';

  /** Un extrait candidat : numéro (touche), titre, raisons, score en mots. */
  let { cand, n, selected, playing, onselect, ontoggle } = $props();
  const label = $derived(scoreLabel(cand.score));
  const tone = $derived(label === 'sûr' ? 'good' : label === 'à écouter' ? 'warn' : 'bad');
</script>

<div class="cand" class:on={selected}>
  <button class="pick" type="button" aria-pressed={selected} onclick={onselect}>
    <kbd class="n">{n}</kbd>
    <span class="main">
      <span class="t">{cand.title}{#if cand.version}<em> {cand.version}</em>{/if}</span>
      <span class="sub"><b class="src">Deezer</b> {cand.artist}{#if duration(cand.duration)} · {duration(cand.duration)}{/if}</span>
      <span class="why">
        {#each cand.reasons as r (r)}<span class="a-tag" class:bad={r.startsWith('version') || r.includes('différent') || r === "pas d'extrait"}>{r}</span>{/each}
      </span>
    </span>
    <span class="score"><b>{cand.score}</b><span class="a-tag {tone}">{label}</span></span>
  </button>
  {#if selected}
    <button class="a-btn play" type="button" onclick={ontoggle} disabled={!cand.has_preview}>
      {playing ? '■ Arrêter' : '▶ Écouter depuis 0:00'}
    </button>
  {/if}
</div>

<style>
  .cand { border: 1px solid var(--a-line); border-radius: 14px; background: var(--a-surface); }
  .cand.on { border-color: var(--a-accent); background: var(--a-surface2); }
  .pick {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 12px;
    align-items: start;
    width: 100%;
    min-height: 44px;
    padding: 12px 14px;
    border: 0;
    background: none;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .n {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--a-line);
    border-radius: 8px;
    font-weight: 700;
  }
  .on .n { background: var(--a-fg); color: var(--a-surface); }
  .main { display: grid; gap: 4px; min-width: 0; }
  .t { font-weight: 600; overflow-wrap: anywhere; }
  .t em { margin-left: 0.3em; font-style: normal; color: var(--a-warn); }
  .sub { color: var(--a-muted); font-size: 0.9em; }
  .src {
    padding: 1px 6px;
    border: 1px solid var(--a-line);
    border-radius: 4px;
    font-size: 0.75em;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .why { display: flex; flex-wrap: wrap; gap: 6px; }
  .score { display: grid; justify-items: end; gap: 4px; }
  .score b { font-size: 1.5em; font-family: var(--a-display); }
  .play { min-height: 44px; margin: 0 14px 14px; }
</style>
