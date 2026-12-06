<script>
  /** Le parcours d'une soirée : où les organisateurs décrochent. */
  let { funnel, days } = $props();

  const top = $derived(Math.max(1, funnel.steps[0]?.n ?? 0));
  const secs = (ms) => {
    if (ms === null) return '–';
    const s = Math.round(ms / 1000);
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
  };
  const drop = (i) => {
    const prev = funnel.steps[i - 1]?.n;
    const n = funnel.steps[i].n;
    return prev ? Math.round(((n - prev) / prev) * 100) : null;
  };
</script>

<section class="a-section" aria-labelledby="funnel-h">
  <div class="a-section-head">
    <h2 id="funnel-h">Le parcours d'une soirée</h2>
    <span class="a-label-dot">{days} jours</span>
  </div>
  <ol>
    {#each funnel.steps as s, i (s.key)}
      {@const d = drop(i)}
      <li>
        <span class="l">{s.label}</span>
        <span class="b"><i style:width="{Math.round((s.n / top) * 100)}%"></i>{#if d !== null && d < 0 && i === 1}<u>{d} %</u>{/if}</span>
        <span class="v">{s.n}</span>
      </li>
    {/each}
  </ol>
  <dl>
    <div><dt>Création → 1re musique</dt><dd>{secs(funnel.firstMusicMs)}</dd></div>
    <div><dt>Scan du QR → dans la partie</dt><dd>{secs(funnel.qrJoinMs)}</dd></div>
    <div><dt>Écrans d'erreur (hors pages introuvables)</dt><dd>{funnel.errorScreens}</dd></div>
  </dl>
  <p class="src">Soirées créées et 1re musique : par soirée ; finies et relancées : par partie. Médianes de la mesure anonyme (depuis le 04/12/2026).</p>
</section>

<style>
  ol { display: grid; gap: 10px; list-style: none; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) 56px; grid-template-areas: 'l v' 'b b'; gap: 6px 12px; align-items: center; }
  .l { grid-area: l; font-weight: 600; color: var(--a-fg); }
  .v {
    grid-area: v;
    font-family: var(--a-display);
    font-size: 1.9rem;
    font-weight: 900;
    line-height: 1;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--a-fg);
  }
  .b { grid-area: b; position: relative; height: 30px; overflow: hidden; border-radius: 9px; background: rgba(255, 255, 255, 0.04); }
  .b i { position: absolute; inset: 0 auto 0 0; border-radius: 9px; background: linear-gradient(90deg, rgba(123, 92, 255, 0.9), rgba(255, 0, 255, 0.9)); }
  .b u {
    position: absolute;
    top: 50%;
    right: 10px;
    transform: translateY(-50%);
    font-family: var(--a-mono);
    font-size: 0.72rem;
    font-weight: 700;
    text-decoration: none;
    color: var(--a-warn);
  }
  dl { display: grid; gap: 8px; padding-top: 4px; border-top: 1px solid var(--a-line); }
  dl div { display: flex; justify-content: space-between; gap: 12px; padding-top: 8px; }
  dt { color: var(--a-muted); }
  dd { font-family: var(--a-display); font-size: 1.3rem; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--a-fg); }
  .src { font-size: 0.8rem; color: var(--a-dim); }
  @media (min-width: 900px) {
    li { grid-template-columns: 190px minmax(0, 1fr) 64px; grid-template-areas: 'l b v'; }
    .b { height: 34px; }
  }
</style>
