<script>
  import { CATALOGUE_FILTERS } from './filters.js';

  /** Pilules de filtre du catalogue, chacune avec son nombre. */
  let { filter, counts, onPick } = $props();
  const fmt = (n) => (n ?? 0).toLocaleString('fr-FR');
</script>

<div class="a-chips" role="group" aria-label="Filtrer les titres">
  {#each CATALOGUE_FILTERS as [k, label, key] (k)}
    <button class="a-chip" type="button" aria-pressed={filter === k} onclick={() => onPick(k)}>{label}<b>{fmt(counts?.[key])}</b></button>
  {/each}
</div>

<style>
  .a-chip { min-height: 44px; }
</style>
