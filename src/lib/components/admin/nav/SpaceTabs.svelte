<script>
  import { page } from '$app/state';
  import { placeOf } from '#lib/shared/admin/spaces.js';

  /** Pages de l'espace courant, en onglets au-dessus de la page. */
  const place = $derived(placeOf(page.url.pathname));
</script>

{#if place && place.space.pages.length > 1}
  <nav class="adm-subnav" aria-label={place.space.label}>
    {#each place.space.pages as [href, label] (href)}
      <a {href} class:on={place.href === href} aria-current={place.href === href ? 'page' : undefined}>{label}</a>
    {/each}
  </nav>
{/if}

<style>
  .adm-subnav {
    display: flex;
    gap: 4px;
    margin: 0 -16px;
    padding: 10px 16px 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  a {
    flex: none;
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 14px;
    border-radius: 99px;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--a-muted);
  }
  a:hover { color: var(--a-fg); background: var(--a-surface); }
  a.on { color: var(--a-fg); background: var(--a-surface2); }
  @media (min-width: 900px) {
    .adm-subnav { margin: 0 -28px; padding: 14px 28px 0; }
  }
</style>
