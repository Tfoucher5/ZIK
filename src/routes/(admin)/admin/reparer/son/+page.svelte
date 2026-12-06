<script>
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import SoundDesk from '#lib/components/admin/son/SoundDesk.svelte';
  import { DESK_FILES, deskLeft, deskTitle } from '#lib/shared/admin/soundDesk.js';

  let { data } = $props();
  let done = $state(0);
  const left = $derived(deskLeft(data.counts?.[data.file], data.tracks.length, done));
  const fmt = (n) => Number(n ?? 0).toLocaleString('fr-FR');
</script>

<div class="adm-page">
  <PageHeader title={data.error ? 'Choisir le son' : deskTitle(data.file, left)}>
    <nav class="a-seg" aria-label="Files du poste">
      {#each DESK_FILES as [k, label] (k)}
        <a href="?f={k}" class:on={data.file === k} aria-current={data.file === k ? 'page' : undefined} data-sveltekit-replacestate>{label} <b>{fmt(data.counts?.[k])}</b></a>
      {/each}
    </nav>
  </PageHeader>
  {#if data.error}
    <p class="a-err" role="alert">Chargement impossible. <a class="a-btn" href="?f={data.file}" data-sveltekit-reload>Réessayer</a></p>
  {:else}
    {#key data.tracks}
      <SoundDesk tracks={data.tracks} bind:done />
    {/key}
  {/if}
</div>

<style>
  .a-err .a-btn { min-height: 44px; }
</style>
