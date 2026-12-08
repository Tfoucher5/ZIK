<script>
  /** Barre des titres choisis, en bas de l'écran : actions en lot. */
  let { n, max = 100, onAdd, onClear } = $props();
</script>

{#if n > 0}
  <div class="lot" role="region" aria-label="Titres choisis">
    <b>{n} titre{n > 1 ? 's' : ''} choisi{n > 1 ? 's' : ''}</b>
    {#if n > max}<span class="over">{max} au plus à la fois : décoche-en {n - max}.</span>{/if}
    <button class="a-btn primary" type="button" disabled={n > max} onclick={onAdd}>Ajouter à une playlist</button>
    <button class="a-btn" type="button" onclick={onClear}>Tout décocher</button>
  </div>
{/if}

<style>
  .lot {
    position: sticky;
    bottom: calc(var(--a-tabs-h) + 12px + env(safe-area-inset-bottom, 0px));
    z-index: 60;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 10px 12px;
    border: 1px solid var(--a-line);
    border-radius: 16px;
    background: var(--a-surface);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  }
  b { flex: 1 1 auto; color: var(--a-fg); }
  .a-btn { min-height: 44px; }
  .over { color: var(--a-warn); font-size: 0.86rem; }
</style>
