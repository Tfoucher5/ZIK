<script>
  /**
   * Ce que la salle voit, en grand : étape, chrono, titre en cours (l'admin
   * seul le voit ici), classement et frise des manches.
   */
  let { s } = $props();

  const rounds = $derived(s.rounds ?? s.maxRounds ?? 0);
  const top = $derived(s.roster.slice(0, 6));
  const max = $derived(s.timerMax ?? s.settings.roundDuration);
  const ring = $derived(
    s.phase === 'round' && s.timer != null && max ? Math.max(0, Math.min(1, s.timer / max)) : null,
  );
  const title = $derived(
    s.phase === 'lobby'
      ? 'Accueil'
      : s.phase === 'starting'
        ? 'Lancement'
        : s.phase === 'gameover'
          ? 'Podium'
          : s.paused
            ? 'En pause'
            : s.phase === 'summary'
              ? 'Réponse'
              : `Manche ${s.round}`,
  );
  const cell = (i) => {
    const n = i + 1;
    if (s.phase === 'gameover' || n < s.round) return 'done';
    if (n === s.round && ['round', 'summary'].includes(s.phase)) return 'now';
    return '';
  };
</script>

<section class="screen" aria-label="Écran du salon {s.code}">
  <div class="stage">
    <span class="lbl">Ce que la salle voit</span>
    <span class="h">{title}</span>
    {#if ring !== null}
      <span class="ring" style:--p={ring}><b>{s.timer}</b></span>
    {/if}
    {#if s.track}
      <p class="heard">Ce que la salle entend : <b>{s.track.artist} · {s.track.title}</b></p>
    {/if}
    {#if s.outage}<p class="a-tag bad">Musique en panne</p>{/if}
  </div>
  <ol class="lb" aria-label="Classement">
    {#each top as p, i (p.username)}
      <li>
        <i class:off={p.offline || p.left} aria-hidden="true"></i>
        <span class="name">{i + 1}. {p.username}</span>
        {#if p.left}<em class="tag">Parti</em>{:else if p.offline}<em class="tag">Hors ligne</em>{/if}
        <span class="pts">{p.score}</span>
      </li>
    {:else}
      <li class="none">Personne encore</li>
    {/each}
  </ol>
</section>

{#if rounds > 0 && rounds <= 60}
  <div class="frise" role="img" aria-label="Manche {s.round} sur {rounds}">
    {#each { length: rounds }, i (i)}<i class={cell(i)}></i>{/each}
  </div>
{/if}

<style>
  .screen {
    display: grid;
    gap: 18px;
    padding: 20px;
    border-radius: 16px;
    background: var(--a-screen);
    box-shadow: 0 0 0 5px var(--a-bezel), 0 0 0 6px rgba(255, 255, 255, 0.13), 0 40px 90px -30px #000;
    color: var(--a-fg);
  }
  .stage { display: grid; align-content: start; gap: 10px; min-width: 0; }
  .lbl { font-family: var(--a-mono); font-size: 0.7rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--a-muted); }
  .h {
    font-family: var(--a-display);
    font-size: clamp(2.6rem, 10vw, 4rem);
    font-weight: 900;
    line-height: 0.88;
    text-transform: uppercase;
  }
  .ring {
    display: grid;
    place-items: center;
    width: 96px;
    height: 96px;
    border-radius: 50%;
    background: conic-gradient(var(--a-accent) calc(var(--p) * 360deg), rgba(255, 255, 255, 0.08) 0);
  }
  .ring b {
    display: grid;
    place-items: center;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: #0b0710;
    font-family: var(--a-display);
    font-size: 2.4rem;
    font-weight: 900;
    font-variant-numeric: tabular-nums;
  }
  .heard { font-size: 0.9rem; color: var(--a-muted); overflow-wrap: anywhere; }
  .heard b { color: var(--a-fg); font-weight: 600; }
  .lb { display: grid; align-content: start; gap: 6px; list-style: none; }
  .lb li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    font-size: 0.9rem;
    font-weight: 600;
  }
  .lb i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--a-good); }
  .lb i.off { background: var(--a-warn); }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pts { font-family: var(--a-display); font-size: 1.2rem; font-weight: 900; font-variant-numeric: tabular-nums; }
  .tag { flex: none; font-size: 0.72rem; font-style: normal; font-weight: 500; color: var(--a-warn); }
  .lb .none { color: var(--a-muted); font-weight: 500; }
  .frise { display: flex; gap: 3px; }
  .frise i { flex: 1; height: 16px; border-radius: 4px; background: rgba(255, 255, 255, 0.07); }
  .frise i.done { background: rgba(61, 220, 132, 0.5); }
  .frise i.now { background: var(--a-accent); box-shadow: 0 0 12px var(--a-accent); }
  @media (max-width: 699px) {
    .lb li:nth-child(n + 4) { display: none; }
  }
  @media (min-width: 700px) {
    .screen { grid-template-columns: minmax(0, 1fr) 36%; padding: 26px 30px; }
  }
</style>
