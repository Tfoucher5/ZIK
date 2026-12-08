<script>
  import { clock } from '#lib/shared/admin/stats-utils.js';
  import { FEED_FILTERS, feedLine, inFilter } from '#lib/shared/admin/dossierFeed.js';

  /** Fil du journal, filtrable, et export pour un test (dossier ou /admin/coeur). */
  let { events, callSeq = null, exportHref, title = "Fil autour de l'appel" } = $props();

  let filter = $state('tout');
  const lines = $derived(events.map((e) => ({ e, l: feedLine(e) })));
  const shown = $derived(lines.filter(({ l }) => inFilter(l, filter)));
  let box = $state();

  // Le fil s'ouvre une heure avant l'appel : on le montre au milieu
  $effect(() => {
    if (!shown.length) return;
    const li = box?.querySelector('li.call');
    if (li) box.scrollTop = li.offsetTop - box.clientHeight / 2;
  });
</script>

<section class="a-card">
  <div class="head">
    <h3 class="a-h2">{title}</h3>
    <div class="a-chips" role="group" aria-label="Filtre du fil">
      {#each FEED_FILTERS as [k, label] (k)}
        <button class="a-chip" aria-pressed={filter === k} onclick={() => (filter = k)}>{label}</button>
      {/each}
    </div>
  </div>
  {#if shown.length}
    <ol bind:this={box}>
      {#each shown as { e, l }, i (i)}
        <li class:call={e.seq === callSeq} class={l.tone}>
          <span class="t">{clock(e.t, true)}</span><span class="n">{e.seq}</span>
          <span class="w">{#if l.who}<b>{l.who}</b>{/if}<span class="v">{l.what}</span></span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="a-muted">Rien dans ce filtre.</p>
  {/if}
  <div class="a-btns">
    <a class="a-btn" href={exportHref} download>Exporter pour un test</a>
  </div>
</section>

<style>
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .head h3 { margin: 0; }
  ol { position: relative; list-style: none; margin: 10px 0 14px; padding: 0; max-height: 480px; overflow-y: auto; }
  li { display: grid; grid-template-columns: auto auto 1fr; gap: 10px; padding: 7px 6px; border-bottom: 1px solid var(--a-line); font-size: 0.9rem; }
  .t, .n { font-family: ui-monospace, monospace; color: var(--a-dim); font-size: 0.8rem; }
  .w { overflow-wrap: anywhere; }
  b { color: var(--a-fg); margin-right: 0.3em; }
  .warn .v { color: var(--a-warn); }
  .bad .v { color: var(--a-bad); }
  .good .v, .info .v { color: var(--a-cyan); }
  li.call { border: 1px solid var(--a-dim); border-radius: 8px; background: var(--a-surface2); }
</style>
