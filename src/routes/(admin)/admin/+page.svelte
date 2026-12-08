<script>
  import { invalidateAll } from '$app/navigation';
  import OnAir from '#lib/components/admin/cockpit/OnAir.svelte';
  import Inbox from '#lib/components/admin/cockpit/Inbox.svelte';
  import VisionTiles from '#lib/components/admin/cockpit/VisionTiles.svelte';
  import Funnel from '#lib/components/admin/cockpit/Funnel.svelte';
  import PlayHeat from '#lib/components/admin/cockpit/PlayHeat.svelte';

  let { data } = $props();
  const dateLabel = $derived(
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(data.now),
  );
  const title = $derived(
    data.salons.length
      ? `${data.salons.length} soirée${data.salons.length > 1 ? 's' : ''} ${data.salons.length > 1 ? 'tournent' : 'tourne'}`
      : data.live.players
        ? 'Ça joue en ligne'
        : 'Calme plat',
  );
  // Porte de mise en prod : aucune partie ni aucun joueur connecté, soirées et rooms
  const shipBlocked = $derived(
    data.live.rooms > 0 || data.salons.some((s) => s.phones > 0 || !['lobby', 'gameover'].includes(s.phase)),
  );

  $effect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') invalidateAll();
    }, 30_000);
    return () => clearInterval(id);
  });
</script>

<div class="adm-page cockpit">
  <header class="top">
    <div>
      <span class="a-label-dot">{dateLabel}</span>
      <h1>{title}</h1>
    </div>
    <div class="a-seg" role="group" aria-label="Période">
      {#each [7, 30] as d (d)}
        <a href="?j={d}" class:on={data.days === d} aria-current={data.days === d ? 'page' : undefined}>{d} jours</a>
      {/each}
    </div>
  </header>

  <div class="hero">
    <OnAir live={data.live} salons={data.salons} />
    <Inbox todo={data.todo} />
  </div>

  {#if data.stats}
    <VisionTiles vision={data.stats.vision} days={data.days} />

    <div class="duo">
      <Funnel funnel={data.stats.funnel} days={data.days} />
      <PlayHeat heat={data.stats.heat} calm={data.stats.calm} {shipBlocked} services={data.services} now={data.now} />
    </div>
  {:else}
    <p class="a-card warn">Chiffres indisponibles pour le moment : la base ne répond pas. Le direct ci-dessus reste à jour.</p>
  {/if}
</div>

<style>
  .cockpit { display: grid; gap: 16px; padding-bottom: 24px; color: var(--a-fg); }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px 24px;
    padding-top: 22px;
  }
  .top > div:first-child { display: grid; gap: 12px; }
  .top .a-label-dot::first-letter { text-transform: uppercase; }
  h1 {
    font-family: var(--a-display);
    font-size: clamp(2.8rem, 12vw, 4.4rem);
    font-weight: 900;
    line-height: 0.86;
    letter-spacing: -0.01em;
    text-transform: uppercase;
    text-wrap: balance;
  }
  .hero, .duo { display: grid; gap: 16px; }
  @media (min-width: 900px) {
    .top { padding-top: 32px; }
  }
  @media (min-width: 1200px) {
    .hero, .duo { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  }
</style>
