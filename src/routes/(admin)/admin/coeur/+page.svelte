<script>
  import { invalidateAll } from '$app/navigation';
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import HeartList from '#lib/components/admin/coeur/HeartList.svelte';
  import HeartNow from '#lib/components/admin/coeur/HeartNow.svelte';
  import HeartPhase from '#lib/components/admin/coeur/HeartPhase.svelte';
  import HeartScreens from '#lib/components/admin/coeur/HeartScreens.svelte';
  import HeartTimers from '#lib/components/admin/coeur/HeartTimers.svelte';
  import HeartHealth from '#lib/components/admin/coeur/HeartHealth.svelte';
  import DossierFeed from '#lib/components/admin/appels/DossierFeed.svelte';

  let { data } = $props();

  // En direct : l'état revient toutes les 3 s, les durées avancent chaque seconde
  let now = $state(Date.now());
  $effect(() => {
    const tick = setInterval(() => (now = Date.now()), 1000);
    const poll = setInterval(() => invalidateAll(), 3000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  });
  const h = $derived(data.heart);
</script>

<div class="adm-page">
  <PageHeader title="Cœur" />
  <div class="a-cols coeur">
    <HeartList salons={data.salons} selCode={h?.code} />
    {#if h}
      <div class="main">
        <HeartNow {h} {now} />
        <HeartPhase {h} />
        <div class="grid">
          <div class="side">
            <HeartScreens {h} {now} />
            <HeartTimers timers={h.timers} {now} />
            <HeartHealth health={h.health} />
          </div>
          <DossierFeed events={h.feed} title="Fil des événements" exportHref="/admin/coeur/export?code={h.code}" />
        </div>
      </div>
    {:else if data.gone}
      <p class="a-card a-empty">Le salon {data.gone} n'est plus ouvert. Son journal reste dans Appels s'il a appelé un admin.</p>
    {:else}
      <p class="a-card a-empty">Aucun salon ouvert pour l'instant.</p>
    {/if}
  </div>
</div>

<style>
  .main, .side { display: grid; gap: 14px; align-content: start; min-width: 0; }
  .grid { display: grid; gap: 14px; }
  @media (min-width: 1000px) {
    .grid { grid-template-columns: minmax(0, 1fr) 340px; }
    .grid .side { order: 2; }
  }
  @media (min-width: 1100px) {
    .a-cols.coeur { grid-template-columns: 260px minmax(0, 1fr); }
  }
</style>
