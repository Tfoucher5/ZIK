<script>
  import { page } from '$app/state';
  import { placeOf } from '#lib/shared/admin/spaces.js';

  let { title, children } = $props();
  const space = $derived(placeOf(page.url.pathname)?.space.label);
</script>

<header class="ph">
  <div class="ph-text">
    {#if space && space !== title}<span class="a-label-dot">{space}</span>{/if}
    <h1>{title}</h1>
  </div>
  {#if children}<div class="ph-actions">{@render children()}</div>{/if}
</header>

<style>
  .ph {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 14px 20px;
    padding: 22px 0 6px;
  }
  .ph-text {
    display: grid;
    gap: 10px;
    min-width: 0;
  }
  h1 {
    font-family: var(--a-display);
    font-size: clamp(2.5rem, 11vw, 4rem);
    font-weight: 900;
    line-height: 0.86;
    letter-spacing: -0.01em;
    text-transform: uppercase;
    text-wrap: balance;
    color: var(--a-fg);
  }
  .ph-actions {
    display: flex;
    max-width: 100%;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  @media (min-width: 900px) {
    .ph { padding-top: 30px; }
  }
</style>
