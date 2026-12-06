<script>
  import { scoreLabel, duration } from '#lib/shared/admin/soundDesk.js';

  /** Un extrait candidat : numéro (touche), titre, raisons, score en grand, écoute. */
  let { cand, n, selected, playing, onselect, ontoggle } = $props();
  const label = $derived(scoreLabel(cand.score));
  const tone = $derived(label === 'sûr' ? 'good' : label === 'à écouter' ? 'warn' : 'bad');
</script>

<div class="cand" class:on={selected}>
  <button class="pick" type="button" aria-pressed={selected} onclick={onselect}>
    <kbd class="n">{n}</kbd>
    <span class="main">
      <span class="t">{cand.title}{#if cand.version}<em>{cand.version}</em>{/if} <span class="a-tag {tone}">{label}</span></span>
      <span class="sub">Deezer · {cand.artist}{#if duration(cand.duration)} · {duration(cand.duration)}{/if}</span>
      {#if cand.reasons.length}
        <span class="why">
          {#each cand.reasons as r (r)}<span class="a-tag" class:bad={r.startsWith('version') || r.includes('différent') || r === "pas d'extrait"}>{r}</span>{/each}
        </span>
      {/if}
    </span>
    <span class="score">{cand.score}<small class="sr">sur 100</small></span>
  </button>
  <button
    class="play"
    class:live={selected}
    type="button"
    onclick={selected ? ontoggle : onselect}
    disabled={!cand.has_preview}
    aria-label={playing ? 'Arrêter' : `Écouter le candidat ${n} depuis 0:00`}
    title={playing ? 'Arrêter' : 'Écouter depuis 0:00'}
  >
    {#if playing}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
    {:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>{/if}
    {#if selected}<span class="lbl" aria-hidden="true">{playing ? 'Arrêter' : 'Écoute'}</span>{/if}
  </button>
</div>

<style>
  .cand {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding-right: 14px;
    border: 1px solid var(--a-line);
    border-radius: 18px;
    background: var(--a-surface);
  }
  .cand.on { border-color: rgba(255, 0, 255, 0.55); background: linear-gradient(90deg, var(--a-accent-soft), transparent); }
  .pick {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
    width: 100%;
    min-height: 44px;
    padding: 14px 0 14px 14px;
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
    width: 34px;
    height: 34px;
    border: 1px solid var(--a-line2);
    border-radius: 9px;
    font-family: var(--a-mono);
    font-weight: 700;
  }
  .on .n { background: var(--a-fg); color: var(--a-bg); }
  .main { display: grid; gap: 4px; min-width: 0; }
  .t { font-weight: 600; overflow-wrap: anywhere; }
  .t em { margin-left: 0.3em; font-style: normal; color: var(--a-warn); }
  .t .a-tag { margin-left: 4px; vertical-align: 1px; }
  .sub { color: var(--a-muted); font-size: 0.9rem; }
  .why { display: flex; flex-wrap: wrap; gap: 6px; }
  .score {
    font-family: var(--a-display);
    font-size: clamp(2rem, 7vw, 2.6rem);
    font-weight: 900;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .play {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 52px;
    height: 48px;
    padding: 0 16px;
    border: 1px solid var(--a-line2);
    border-radius: 99px;
    background: var(--a-surface2);
    color: var(--a-fg);
    font-family: var(--a-display);
    font-size: 1rem;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .play.live { border-color: var(--a-fg); background: var(--a-fg); color: var(--a-bg); }
  .play:disabled { opacity: 0.4; cursor: not-allowed; }
  .play svg { width: 18px; height: 18px; fill: currentColor; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: 599px) {
    .lbl { display: none; }
    .why .a-tag { font-size: 0.72rem; }
  }
</style>
