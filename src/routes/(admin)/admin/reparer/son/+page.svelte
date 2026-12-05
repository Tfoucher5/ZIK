<script>
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import SoundDesk from '#lib/components/admin/son/SoundDesk.svelte';
  import { DESK_FILES } from '#lib/shared/admin/soundDesk.js';

  let { data } = $props();
  const fmt = (n) => Number(n ?? 0).toLocaleString('fr-FR');
</script>

<div class="adm-page">
  <PageHeader title="Choisir le son" />
  <nav class="a-chips" aria-label="Files du poste">
    {#each DESK_FILES as [k, label] (k)}
      <a class="a-chip" href="?f={k}" aria-current={data.file === k ? 'page' : undefined} data-sveltekit-replacestate>{label}<b>{fmt(data.counts?.[k])}</b></a>
    {/each}
  </nav>
  {#if data.error}
    <p class="a-err" role="alert">Chargement impossible. <a class="a-btn" href="?f={data.file}" data-sveltekit-reload>Réessayer</a></p>
  {:else}
    {#key data.tracks}
      <SoundDesk tracks={data.tracks} />
    {/key}
  {/if}
</div>

<style>
  .a-chips { margin-bottom: 16px; }
  .a-err .a-btn { min-height: 44px; }
  .a-chip { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; }
</style>
