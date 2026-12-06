<script>
  /** Le bac : les titres qui attendent, celui en cours en tête, et l'avancement. */
  let { queue, done, total } = $props();

  const MAX = 7;
  const shown = $derived(queue.slice(0, MAX));
  const pct = $derived(total ? Math.round((100 * done) / total) : 0);
  const why = (t) =>
    t.issues?.length ? `signalé ${t.issues.reduce((s, i) => s + (i.count ?? 1), 0)}×` : t.deezer_id ? 'son à confirmer' : 'pas de son';
</script>

<section class="bac" aria-label="Titres de la file">
  <ol>
    {#each shown as t, i (t.id)}
      <li class:now={i === 0} aria-current={i === 0 ? 'true' : undefined}>
        {#if t.cover_url}<img src={t.cover_url} alt="" width="44" height="44" loading="lazy" />{:else}<span class="cover">{t.title.slice(0, 1)}</span>{/if}
        <span class="txt">
          <b>{t.title}</b>
          <small>{t.artist} · {why(t)}</small>
        </span>
      </li>
    {/each}
  </ol>
  {#if queue.length > MAX}<p class="more">et {queue.length - MAX} autre{queue.length - MAX > 1 ? 's' : ''}</p>{/if}
  <div class="prog">
    <span>{done} / {total} traités</span>
    <span class="bar"><i style:width="{pct}%"></i></span>
  </div>
</section>

<style>
  .bac {
    display: grid;
    align-content: start;
    gap: 14px;
    padding: 12px;
    border: 1px solid transparent;
    border-radius: 22px;
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      var(--a-edge) border-box;
  }
  ol { display: grid; gap: 4px; list-style: none; }
  li { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 12px; align-items: center; padding: 8px; border-radius: 14px; }
  li.now { background: var(--a-surface2); }
  img, .cover { width: 44px; height: 44px; border-radius: 9px; object-fit: cover; }
  .cover { display: grid; place-items: center; background: var(--a-grad); font-weight: 800; }
  .txt { display: grid; min-width: 0; }
  .txt b, .txt small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt b { font-weight: 600; }
  .txt small { font-size: 0.85rem; color: var(--a-muted); }
  .more { padding: 0 8px; font-size: 0.85rem; color: var(--a-muted); }
  .prog { display: grid; gap: 8px; padding: 4px 8px 8px; font-family: var(--a-mono); font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--a-muted); }
  .bar { display: block; height: 4px; overflow: hidden; border-radius: 2px; background: var(--a-line); }
  .bar i { display: block; height: 100%; background: var(--a-grad); }
</style>
