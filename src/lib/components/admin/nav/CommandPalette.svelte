<script>
  import { page } from '$app/state';
  import SearchPanel from './SearchPanel.svelte';

  /** Fenêtre Chercher, ouverte par Ctrl+K (ou ⌘K) de partout dans l'admin. */
  let { palette, open = $bindable(false) } = $props();

  let before = null;

  function close() {
    open = false;
  }

  // Le focus revient là où il était avant l'ouverture (lu avant que le champ le prenne)
  $effect.pre(() => {
    if (open) before = document.activeElement;
    else if (before) {
      before.focus?.();
      before = null;
    }
  });

  function keydown(e) {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 'k') {
      e.preventDefault();
      // Sur la page Chercher, son propre champ suffit
      const field = page.url.pathname === '/admin/plus' && document.querySelector('.adm-main input[type=search]');
      if (field) field.focus();
      else open = !open;
    }
  }
</script>

<svelte:window onkeydown={keydown} />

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
