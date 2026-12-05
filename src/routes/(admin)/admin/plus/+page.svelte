<script>
  import { getContext } from 'svelte';
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import SearchPanel from '#lib/components/admin/nav/SearchPanel.svelte';
  import SpaceList from '#lib/components/admin/nav/SpaceList.svelte';

  // Chercher : remplace « Plus ». Vide, il montre les 9 espaces et les dernières fiches
  const palette = getContext('adminPalette');
</script>

<div class="adm-page">
  <PageHeader title="Chercher" />
  <div class="a-stack">
    <SearchPanel {palette} />
    {#if !palette.query.trim()}
      <h2 class="a-h2">Les 9 espaces</h2>
      <SpaceList />
    {/if}
  </div>
</div>
