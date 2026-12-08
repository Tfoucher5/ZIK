<script>
  import { goalProgress } from '#lib/shared/admin/cockpit.js';

  /** Un des 3 chiffres de la vision, en grand, avec sa cible et sa courbe sur 12 semaines. */
  let { label, value, previous = null, series = null, note, extra = '', href, goal = null } = $props();

  const g = $derived(goalProgress(value, goal));
  const fmt = (n) => n.toLocaleString('fr-FR');

  const delta = $derived(previous === null ? null : value - previous);
  const W = 300;
  const H = 80;
  const path = $derived.by(() => {
    if (!series?.length) return null;
    const max = Math.max(1, ...series);
    const step = W / Math.max(1, series.length - 1);
    const pts = series.map((v, i) => `${(i * step).toFixed(1)} ${(H - 4 - (v / max) * (H - 12)).toFixed(1)}`);
    return { line: `M${pts.join(' L')}`, area: `M${pts.join(' L')} V${H} H0Z` };
  });
  const uid = $props.id();
</script>

<a class="tile" {href}>
  <span class="lb">{label}</span>
  <span class="n">{fmt(value)}</span>
  <span class="d">
    {#if delta !== null}
      <b class:up={delta > 0} class:down={delta < 0}>{delta > 0 ? '▲ +' : delta < 0 ? '▼ −' : '= '}{Math.abs(delta)}</b> vs période d'avant
    {/if}
    {#if extra}<span>{extra}</span>{/if}
  </span>
  {#if g}
    <span class="goal" class:met={!g.left}>
      <span class="bar"><i style:width="{Math.floor(g.part * 100)}%"></i></span>
      <span>{g.left ? `Cible ${fmt(g.goal)} · encore ${fmt(g.left)}` : `Cible ${fmt(g.goal)} atteinte`}</span>
    </span>
  {/if}
  {#if path}
    <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="a{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff00ff" stop-opacity=".35" /><stop offset="1" stop-color="#7b5cff" stop-opacity="0" /></linearGradient>
        <linearGradient id="l{uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7b5cff" /><stop offset="1" stop-color="#ff00ff" /></linearGradient>
      </defs>
      <path d={path.area} fill="url(#a{uid})" />
      <path d={path.line} fill="none" stroke="url(#l{uid})" stroke-width="2.5" vector-effect="non-scaling-stroke" />
    </svg>
  {/if}
  <span class="note">{note}</span>
</a>

<style>
  .tile {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 20px;
    border: 1px solid transparent;
    border-radius: 22px;
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      var(--a-edge) border-box;
    color: var(--a-fg);
  }
  .tile:hover {
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      linear-gradient(170deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.05)) border-box;
  }
  .lb {
    font-family: var(--a-mono);
    font-size: 0.7rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--a-muted);
  }
  .n {
    margin-top: 6px;
    font-family: var(--a-display);
    font-size: clamp(4.5rem, 18vw, 6rem);
    font-weight: 900;
    line-height: 0.86;
    font-variant-numeric: tabular-nums;
  }
  .d { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 0.88rem; color: var(--a-muted); }
  .d b { font-weight: 700; color: var(--a-muted); }
  .d b.up { color: var(--a-good); }
  .d b.down { color: var(--a-bad); }
  .goal { display: grid; gap: 6px; font-size: 0.85rem; color: var(--a-muted); }
  .goal.met { color: var(--a-good); }
  .bar { display: block; height: 6px; overflow: hidden; border-radius: 3px; background: var(--a-line); }
  .bar i { display: block; height: 100%; background: var(--a-grad); }
  .met .bar i { background: var(--a-good); }
  svg { display: block; width: 100%; height: 72px; margin-top: 8px; }
  .note { margin-top: auto; font-size: 0.8rem; color: var(--a-dim); }
</style>
