<script>
  /** Quand on joue (soirées, 4 semaines), le créneau calme pour livrer et l'état des services. */
  let { heat, calm, shipBlocked, services, now } = $props();

  const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const max = $derived(Math.max(1, ...heat.flat()));
  const when = $derived.by(() => {
    if (!calm) return null;
    const fmt = (t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }).format(t);
    const sameDay = fmt(calm.at) === fmt(now);
    const tomorrow = fmt(calm.at) === fmt(now + 864e5);
    return `${sameDay ? "aujourd'hui" : tomorrow ? 'demain' : fmt(calm.at)} ${calm.from} h – ${calm.to} h`;
  });
  const LEVEL = { ok: 'good', suspect: 'warn', incident: 'bad' };
  const WORD = { ok: ' OK', suspect: ' perturbé', incident: ' en panne', unknown: ' pas encore mesuré' };
</script>

<section class="a-section" aria-labelledby="heat-h">
  <div class="a-section-head">
    <h2 id="heat-h">Quand on joue</h2>
    <span class="a-label-dot">4 semaines</span>
  </div>
  <div class="heat" role="img" aria-label="Parties de soirée par jour et par heure sur 4 semaines">
    {#each heat as row, d (d)}
      <span class="day">{DAYS[d]}</span>
      {#each row as v, h (h)}<i style:--v={(0.05 + (v / max) * 0.9).toFixed(2)} title="{DAYS[d]} {h} h : {v} partie{v > 1 ? 's' : ''}"></i>{/each}
    {/each}
    <span></span>
    {#each { length: 24 }, h (h)}<span class="hr">{h % 6 === 0 ? `${h} h` : ''}</span>{/each}
  </div>
  <div class="ship" class:no={shipBlocked}>
    <b>{shipBlocked ? 'Des parties sont en cours : pas de mise en prod maintenant' : 'Aucune partie en cours : la mise en prod est possible'}</b>
    {#if when}<span>Prochain créneau calme : {when}</span>{/if}
  </div>
  <ul class="svc" aria-label="Services">
    {#each services as s (s.key)}
      <li class="a-tag {LEVEL[s.level] ?? ''}">● {s.label}{WORD[s.level] ?? ''}</li>
    {/each}
  </ul>
</section>

<style>
  .heat {
    display: grid;
    grid-template-columns: 30px repeat(24, minmax(0, 1fr));
    gap: 2px;
    font-family: var(--a-mono);
    font-size: 0.58rem;
    color: var(--a-dim);
  }
  .heat i { aspect-ratio: 1; border-radius: 2px; background: rgba(255, 0, 255, var(--v)); }
  .day { display: flex; align-items: center; }
  .hr { white-space: nowrap; }
  .ship {
    display: grid;
    gap: 3px;
    padding: 14px;
    border: 1px solid rgba(61, 220, 132, 0.25);
    border-radius: 16px;
    background: var(--a-good-soft);
  }
  .ship.no { border-color: rgba(255, 179, 71, 0.3); background: var(--a-warn-soft); }
  .ship b {
    font-family: var(--a-display);
    font-size: 1.1rem;
    font-weight: 800;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    line-height: 1.1;
    color: var(--a-fg);
  }
  .ship span { font-size: 0.88rem; color: var(--a-muted); }
  .svc { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; }
  @media (min-width: 900px) {
    .heat { gap: 3px; font-size: 0.62rem; }
  }
</style>
