<script>
  import { phaseLabel } from '../salons/phase.js';

  /** Ce qui tourne en ce moment : joueurs connectés et soirées en mini-TV. */
  let { live, salons } = $props();

  const MAX = 6;
  const shown = $derived(salons.slice(0, MAX));
  const progress = (s) =>
    s.phase === 'gameover' ? 100 : s.rounds ? Math.round((Math.max(0, s.round - 1) / s.rounds) * 100) : 0;
  const detail = $derived(
    [
      live.salons && `${live.salons} soirée${live.salons > 1 ? 's' : ''} ZIK`,
      live.rooms && `${live.rooms} room${live.rooms > 1 ? 's' : ''} en ligne`,
    ]
      .filter(Boolean)
      .join(' · '),
  );
</script>

<section class="onair" class:on={live.players > 0} aria-label="En ce moment">
  <div class="hd">
    {#if live.players > 0}<span class="rec">En direct</span>{:else}<span class="a-label-dot">En ce moment</span>{/if}
    <a class="all" href="/admin/salons">Tout voir ›</a>
  </div>
  <div class="big">
    <span class="n">{live.players}</span>
    <p>
      <b>{live.players === 1 ? 'joueur connecté' : 'joueurs connectés'}</b>
      {detail || 'Aucune soirée ni room ouverte'}
    </p>
  </div>
  {#if shown.length}
    <ul class="tvs">
      {#each shown as s (s.code)}
        <li>
          <a class="tv" class:alert={s.calling} href={s.calling ? '/admin/salons' : `/admin/salons#${s.code}`}>
            {#if s.calling}<span class="sos">Appelle</span>{/if}
            <span class="c"><span>{s.code}</span><span>{s.pro ? 'PRO' : 'GRATUIT'}</span></span>
            <span class="t">{s.players} joueur{s.players > 1 ? 's' : ''}</span>
            <span class="m">{phaseLabel(s)}</span>
            <span class="bar"><i style:width="{progress(s)}%"></i></span>
          </a>
        </li>
      {/each}
    </ul>
    {#if salons.length > MAX}<p class="more">et {salons.length - MAX} autre{salons.length - MAX > 1 ? 's' : ''}</p>{/if}
  {/if}
</section>

<style>
  .onair {
    position: relative;
    display: grid;
    align-content: start;
    gap: 6px;
    min-width: 0;
    padding: 18px;
    border: 1px solid transparent;
    border-radius: 22px;
    background:
      radial-gradient(120% 120% at 0% 0%, #1a0a20 0%, var(--a-surface) 55%) padding-box,
      var(--a-edge) border-box;
  }
  .onair.on {
    background:
      radial-gradient(120% 120% at 0% 0%, #24092a 0%, var(--a-surface) 55%) padding-box,
      linear-gradient(170deg, rgba(255, 0, 255, 0.5), rgba(255, 255, 255, 0.03)) border-box;
  }
  .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .rec {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border-radius: 6px;
    background: var(--a-accent);
    color: #fff;
    font-family: var(--a-mono);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.2em;
    text-transform: uppercase;
  }
  .rec::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: blink 1.2s infinite; }
  @keyframes blink { 50% { opacity: 0.2; } }
  .all { font-size: 0.85rem; font-weight: 600; color: var(--a-muted); }
  .all:hover { color: var(--a-fg); }
  .big { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; }
  .n {
    font-family: var(--a-display);
    font-size: clamp(5rem, 22vw, 7.5rem);
    font-weight: 900;
    line-height: 0.86;
    font-variant-numeric: tabular-nums;
    color: var(--a-fg);
  }
  .big p { color: var(--a-muted); font-size: 0.95rem; line-height: 1.35; }
  .big b {
    display: block;
    font-family: var(--a-display);
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--a-fg);
  }
  .tvs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 12px;
    list-style: none;
  }
  .tv {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
    aspect-ratio: 16 / 9;
    padding: 9px 10px;
    border-radius: 10px;
    background: radial-gradient(90% 80% at 30% 0%, #1b0a20, #060608 70%);
    box-shadow: 0 0 0 3px #121219, 0 0 0 4px rgba(255, 255, 255, 0.12), 0 20px 40px -18px #000;
    color: var(--a-fg);
  }
  .tv:hover { box-shadow: 0 0 0 3px #121219, 0 0 0 4px rgba(255, 255, 255, 0.35), 0 20px 40px -18px #000; }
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
  .more { font-size: 0.85rem; color: var(--a-muted); }
  @media (min-width: 600px) {
    .tvs { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (prefers-reduced-motion: reduce) { .rec::before { animation: none; } }
</style>
