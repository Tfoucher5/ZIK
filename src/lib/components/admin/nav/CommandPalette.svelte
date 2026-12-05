<script>
  import SearchPanel from './SearchPanel.svelte';

  /** Fenêtre Chercher, ouverte par Ctrl+K (ou ⌘K) de partout dans l'admin. */
  let { palette, open = $bindable(false) } = $props();

  function close() {
    open = false;
  }

  function shortcut(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open = !open;
    }
  }
</script>

<svelte:window onkeydown={shortcut} />

{#if open}
  <div class="cp-back" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
    <div class="cp" role="dialog" aria-modal="true" aria-label="Chercher dans l'admin">
      <SearchPanel {palette} onClose={close} autofocus />
    </div>
  </div>
{/if}

<style>
  .cp-back {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    justify-items: center;
    align-items: start;
    padding: 8vh 12px 12px;
    background: rgba(5, 4, 8, 0.72);
  }
  .cp {
    width: min(680px, 100%);
    padding: 12px;
    border: 1px solid var(--a-line);
    border-radius: 18px;
    background: var(--a-bg);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  }
</style>
