<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getContext } from 'svelte';
  import { SvelteSet, SvelteURLSearchParams } from 'svelte/reactivity';
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import TrackList from '#lib/components/admin/tracks/TrackList.svelte';
  import TrackSheet from '#lib/components/admin/tracks/TrackSheet.svelte';
  import CatalogueFilters from '#lib/components/admin/catalogue/CatalogueFilters.svelte';
  import LotBar from '#lib/components/admin/catalogue/LotBar.svelte';
  import PlaylistPickSheet from '#lib/components/admin/catalogue/PlaylistPickSheet.svelte';
  import { EMPTY } from '#lib/components/admin/catalogue/filters.js';

  let { data, form } = $props();
  const adminCtx = getContext('adminToken');
  const token = $derived(adminCtx?.token ?? '');

  const SORTS = [
    ['recent', 'Ajoutés récemment'],
    ['played', 'Les plus joués'],
    ['artist', 'Artiste (A → Z)'],
    ['title', 'Titre (A → Z)'],
  ];

  let sheetOpen = $state(false);
  let picking = $state(false);
  let lotIds = $state([]);
  const selected = new SvelteSet();
  let searchTimer;

  const totalPages = $derived(Math.max(1, Math.ceil(data.count / data.pageSize)));

  function setParam(key, value) {
    const p = new SvelteURLSearchParams(page.url.searchParams);
    if (value && value !== 'all' && value !== 'recent') p.set(key, value);
    else p.delete(key);
    if (key !== 'page') p.delete('page');
    p.delete('open');
    goto(`?${p}`, { reset: key === 'page', keepFocus: key === 'q' });
  }

  function onSearch(e) {
    clearTimeout(searchTimer);
    const v = e.currentTarget.value;
    searchTimer = setTimeout(() => setParam('q', v.trim()), 300);
  }
  $effect(() => () => clearTimeout(searchTimer));

  // Fiche ouverte dans l'adresse : une adresse copiée rouvre la même vue
  function openTrack(id) {
    const p = new SvelteURLSearchParams(page.url.searchParams);
    p.set('open', id);
    goto(`?${p}`, { noScroll: true, keepFocus: true });
  }
  // Fiche fermée : « open » quitte l'adresse (seulement après une ouverture)
  let wasOpen = false;
  $effect(() => {
    if (sheetOpen) {
      wasOpen = true;
      return;
    }
    if (!wasOpen) return;
    wasOpen = false;
    const p = new SvelteURLSearchParams(page.url.searchParams);
    p.delete('open');
    goto(`?${p}`, { noScroll: true, keepFocus: true, replaceState: true });
  });

  const filtered = $derived(!data.q && data.page === 1);
  function addLot() {
    lotIds = [...selected];
    picking = true;
  }
</script>

<div class="adm-page">
  <PageHeader title="Titres" />

  <div class="a-stack">
    <div class="a-toolbar">
      <label class="a-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span class="a-sr">Rechercher un titre</span>
        <input type="search" placeholder="Titre, artiste, année…" value={data.q} oninput={onSearch} />
      </label>
      <select class="a-select sort" aria-label="Trier" value={data.sort} onchange={(e) => setParam('sort', e.currentTarget.value)}>
        {#each SORTS as [k, l] (k)}<option value={k}>{l}</option>{/each}
      </select>
    </div>

    <CatalogueFilters filter={data.filter} counts={data.counts} onPick={(k) => setParam('f', k)} />

    {#if form?.error && !sheetOpen && !picking}<p class="a-card bad">{form.error}</p>{/if}
    {#if data.error}<p class="a-card bad">Chargement impossible. Réessaie. <span class="a-muted">({data.error})</span></p>{/if}

    {#if !data.tracks.length && !data.error}
      {#if filtered}
        <p class="a-card a-empty">{EMPTY[data.filter]}</p>
      {:else if data.page > 1}
        <p class="a-card a-empty">Plus de titres sur cette page. <button class="a-btn small" type="button" onclick={() => setParam('page', '')}>Revenir à la première page</button></p>
      {:else}
        <p class="a-card a-empty">Aucun titre ne correspond.</p>
      {/if}
    {:else if data.tracks.length}
      <TrackList
        tracks={data.tracks} count={data.count} page={data.page} {totalPages} {selected}
        onOpen={openTrack}
        onPage={(n) => setParam('page', String(n))}
      />
    {/if}

    <LotBar n={selected.size} onAdd={addLot} onClear={() => selected.clear()} />
  </div>
</div>

<TrackSheet bind:sheetOpen {token} {form} />
<PlaylistPickSheet bind:open={picking} ids={lotIds} onDone={() => selected.clear()} />

<style>
  .sort { flex: 0 0 auto; width: auto; }
  .sort, .a-search { min-height: 44px; }
</style>
