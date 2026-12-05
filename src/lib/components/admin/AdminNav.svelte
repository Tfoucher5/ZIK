<script>
  import { page } from '$app/state';
  import { ADMIN_SPACES, ADMIN_GROUPS, ADMIN_MOBILE } from '#lib/data/adminSpaces.js';
  import { placeOf } from '#lib/shared/admin/spaces.js';
  import SpaceIcon from './nav/SpaceIcon.svelte';

  /** Navigation de l'admin en 9 espaces : barre latérale sur PC, 5 onglets en bas sur mobile. */
  let { alerts, onSearch } = $props();

  const here = $derived(page.url.pathname);
  const current = $derived(placeOf(here)?.space.id ?? (here === '/admin/plus' ? 'chercher' : null));
  const badges = $derived({
    cockpit: alerts?.todo ?? 0,
    reparer: alerts?.issues ?? 0,
    direct: alerts?.live.calls ?? 0,
  });
  const mobile = ADMIN_MOBILE.map((id) => ADMIN_SPACES.find((s) => s.id === id));
</script>

{#snippet marks(id)}
  {#if badges[id] > 0}
    <em class="adm-badge" title={id === 'direct' ? 'Soirée qui appelle un admin' : null}>{badges[id]}</em>
  {:else if id === 'direct' && alerts?.live.salons > 0}
    <i class="adm-live" title="Soirée en cours"></i>
  {/if}
{/snippet}

<nav class="adm-side" aria-label="Espaces de l'admin">
  <a href="/" class="adm-logo">ZIK <span>admin</span></a>
  <button type="button" class="adm-find" onclick={onSearch}>
    <SpaceIcon name="chercher" />
    <span>Chercher</span>
    <kbd>Ctrl</kbd><kbd>K</kbd>
  </button>
  {#each ADMIN_GROUPS as g (g)}
    <span class="adm-group">{g}</span>
    {#each ADMIN_SPACES.filter((s) => s.group === g) as s (s.id)}
      <a href={s.pages[0][0]} class="adm-space" class:on={current === s.id} aria-current={current === s.id ? 'page' : undefined} title={s.question}>
        <SpaceIcon name={s.id} />
        <span>{s.label}</span>
        {@render marks(s.id)}
      </a>
    {/each}
  {/each}
</nav>

<nav class="adm-tabs" aria-label="Espaces de l'admin">
  {#each mobile as s (s.id)}
    <a href={s.pages[0][0]} class="adm-tab" class:on={current === s.id} aria-current={current === s.id ? 'page' : undefined}>
      <SpaceIcon name={s.id} />
      <span>{s.id === 'direct' ? 'Direct' : s.label}</span>
      {@render marks(s.id)}
    </a>
  {/each}
  <a href="/admin/plus" class="adm-tab" class:on={current === 'chercher' || !current} aria-current={current === 'chercher' ? 'page' : undefined}>
    <SpaceIcon name="chercher" />
    <span>Chercher</span>
  </a>
</nav>

<style>
  .adm-side { display: none; }
  .adm-tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 100;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom, 0px));
    background: rgba(21, 19, 28, 0.96);
    backdrop-filter: blur(12px);
    border-top: 1px solid var(--a-line);
  }
  .adm-tab {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 3px;
    min-height: 48px;
    padding: 6px 0;
    border-radius: 12px;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--a-dim);
  }
  .adm-tab.on { color: var(--a-accent); }
  .adm-tab.on::before {
    content: '';
    position: absolute;
    top: -6px;
    width: 28px;
    height: 3px;
    border-radius: 0 0 3px 3px;
    background: var(--a-accent);
  }
  .adm-badge {
    position: absolute;
    top: 2px;
    left: calc(50% + 6px);
    padding: 1px 5px;
    border-radius: 99px;
    background: var(--a-bad);
    color: #2a0606;
    font-size: 0.62rem;
    font-style: normal;
    font-weight: 800;
  }
  .adm-live {
    position: absolute;
    top: 6px;
    left: calc(50% + 8px);
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--a-good);
  }

  @media (min-width: 900px) {
    .adm-tabs { display: none; }
    .adm-side {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      display: grid;
      grid-auto-rows: max-content;
      gap: 2px;
      padding: 20px 12px;
      border-right: 1px solid var(--a-line);
    }
    .adm-logo {
      padding: 0 12px 16px;
      font-family: var(--a-display);
      font-size: 1.45rem;
      font-weight: 800;
      color: var(--a-fg);
    }
    .adm-logo span { color: var(--a-accent); }
    .adm-find {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
      padding: 10px 12px;
      border: 1px solid var(--a-line);
      border-radius: 99px;
      background: transparent;
      color: var(--a-muted);
      font: inherit;
      font-size: 0.92rem;
      cursor: pointer;
    }
    .adm-find:hover { color: var(--a-fg); border-color: var(--a-muted); }
    .adm-find span { flex: 1; text-align: left; }
    kbd {
      padding: 1px 6px;
      border: 1px solid var(--a-line);
      border-radius: 5px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.7rem;
    }
    .adm-group {
      margin-top: 14px;
      padding: 0 12px 4px;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--a-dim);
    }
    .adm-space {
      display: grid;
      grid-template-columns: 22px 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 0.92rem;
      font-weight: 600;
      color: var(--a-muted);
    }
    .adm-space:hover { background: var(--a-surface); color: var(--a-fg); }
    .adm-space.on { background: var(--a-accent-soft); color: var(--a-fg); }
    .adm-space .adm-badge, .adm-space .adm-live { position: static; }
  }
</style>
