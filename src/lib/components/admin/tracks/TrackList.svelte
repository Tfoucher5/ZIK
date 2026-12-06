<script>
  import TrackCover from './TrackCover.svelte';
  import TrackHealth from './TrackHealth.svelte';
  import { togglePage } from './selection.js';

  /** Titres du catalogue avec leur santé et la sélection : liste sur mobile, tableau sur PC. */
  let { tracks, count, page, totalPages, selected, onOpen, onPage } = $props();

  const fmt = (n) => n.toLocaleString('fr-FR');
  const allOn = $derived(tracks.length > 0 && tracks.every((t) => selected.has(t.id)));
  const toggleAll = () => togglePage(selected, tracks.map((t) => t.id));
  const toggle = (id) => (selected.has(id) ? selected.delete(id) : selected.add(id));
</script>

{#snippet pick(t)}
  <label class="pick">
    <input type="checkbox" checked={selected.has(t.id)} onchange={() => toggle(t.id)} />
    <span class="a-sr">Choisir « {t.title} »</span>
  </label>
{/snippet}

{#snippet found(t)}
  {#if t.found === null}
    <span class="a-muted">pas joué</span>
  {:else}
    <span class="found"><span class="bar" aria-hidden="true"><i class:low={t.low} style="width:{t.found}%"></i></span>{t.found} %</span>
  {/if}
{/snippet}

<p class="a-muted count">{fmt(count)} titre{count > 1 ? 's' : ''}</p>
<ul class="a-list mobile">
  {#each tracks as t (t.id)}
    <li class="m-row">
      {@render pick(t)}
      <button class="a-row" type="button" onclick={() => onOpen(t.id)}>
        <TrackCover {t} />
        <span class="a-row-main">
          <span class="a-row-title">{t.title}</span>
          <span class="a-row-sub">{t.artist}{t.year ? ` · ${t.year}` : ''}</span>
          <span class="tags">
            <TrackHealth {t} />
            {#if !t.cover_url}<em class="a-tag warn">sans pochette</em>{/if}
          </span>
        </span>
      </button>
    </li>
  {/each}
</ul>

<div class="a-table-wrap desktop">
  <table class="a-table">
    <thead>
      <tr>
        <th class="ck"><label class="pick"><input type="checkbox" checked={allOn} onchange={toggleAll} /><span class="a-sr">Choisir toute la page</span></label></th>
        <th>Titre</th>
        <th>Son</th>
        <th>Pochette</th>
        <th class="num">Année</th>
        <th>Trouvé</th>
        <th class="num">Playlists</th>
      </tr>
    </thead>
    <tbody>
      {#each tracks as t (t.id)}
        <tr class:on={selected.has(t.id)}>
          <td class="ck">{@render pick(t)}</td>
          <td>
            <button class="cell" type="button" onclick={() => onOpen(t.id)}>
              <TrackCover {t} size="sm" />
              <span class="cell-main"><b>{t.title}</b><span class="a-muted">{t.artist}</span></span>
            </button>
          </td>
          <td><TrackHealth {t} /></td>
          <td>{#if t.cover_url}<span class="a-muted">oui</span>{:else}<em class="a-tag warn">manque</em>{/if}</td>
          <td class="num">{t.year ?? '—'}</td>
          <td>{@render found(t)}</td>
          <td class="num">{t.playlist_count}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

{#if totalPages > 1}
  <nav class="a-pager">
    <button class="a-btn small" disabled={page <= 1} onclick={() => onPage(page - 1)}>← Précédent</button>
    <span>{page} / {totalPages}</span>
    <button class="a-btn small" disabled={page >= totalPages} onclick={() => onPage(page + 1)}>Suivant →</button>
  </nav>
{/if}

<style>
  .count { font-size: 0.82rem; }
  .tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 3px; }
  .m-row { display: flex; align-items: center; }
  .m-row .a-row { flex: 1; min-width: 0; }
  tr.on { background: var(--a-surface2); }
  .a-pager .a-btn { min-height: 44px; }
  .pick { display: grid; place-items: center; width: 44px; min-height: 44px; flex: none; cursor: pointer; }
  .pick input { width: 20px; height: 20px; accent-color: var(--a-fg); cursor: pointer; }
  .ck { width: 52px; padding-left: 4px; padding-right: 0; }
  .found { display: inline-flex; align-items: center; gap: 8px; font-family: 'JetBrains Mono', monospace; font-size: 0.82rem; white-space: nowrap; }
  .bar { width: 80px; height: 5px; border-radius: 99px; background: var(--a-surface2); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--a-fg); }
  .bar i.low { background: var(--a-warn); }

  .desktop { display: none; }
  @media (min-width: 900px) {
    .mobile { display: none; }
    .desktop { display: block; }
  }
  .cell {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 240px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .cell:hover b { color: var(--a-accent); }
  .cell-main { display: grid; min-width: 0; }
  .cell-main .a-muted { font-size: 0.82rem; }
</style>
