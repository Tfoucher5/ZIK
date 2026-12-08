<script>
  import { page } from '$app/state';
  import { ADMIN_SPACES, ADMIN_GROUPS, ADMIN_MOBILE } from '#lib/data/adminSpaces.js';
  import { placeOf } from '#lib/shared/admin/spaces.js';
  import SpaceIcon from './nav/SpaceIcon.svelte';
  import SiteState from './nav/SiteState.svelte';

  /** Navigation de l'admin en 9 espaces : barre latérale sur PC, 5 onglets en bas sur mobile. */
  let { alerts, alertsFailed = false, onSearch } = $props();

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

<header class="adm-mtop">
  <a href="/" class="adm-logo">ZIK <i></i></a>
  <SiteState {alerts} failed={alertsFailed} compact />
</header>

<nav class="adm-side" aria-label="Espaces de l'admin">
  <a href="/" class="adm-logo">ZIK <i></i> <span>admin</span></a>
  <SiteState {alerts} failed={alertsFailed} />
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
  <a href="/admin/plus" class="adm-tab" class:on={!ADMIN_MOBILE.includes(current)} aria-current={current === 'chercher' ? 'page' : undefined}>
    <SpaceIcon name="chercher" />
    <span>Chercher</span>
  </a>
</nav>

<style>
  .adm-side { display: none; }
  .adm-mtop {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px 0;
  }
  .adm-mtop .adm-logo { padding: 0; }
  .adm-logo {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--a-display);
    font-size: 1.6rem;
    font-weight: 900;
    color: var(--a-fg);
  }
  .adm-logo i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--a-accent);
    box-shadow: 0 0 10px var(--a-accent);
  }
  .adm-tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 100;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom, 0px));
    background: rgba(7, 7, 11, 0.92);
    backdrop-filter: blur(14px) saturate(1.4);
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
  .adm-tab.on { color: var(--a-fg); }
  .adm-tab.on :global(svg) { color: var(--a-accent); }
  .adm-badge {
    position: absolute;
    top: 2px;
    left: calc(50% + 6px);
    padding: 1px 5px;
    border-radius: 99px;
    background: var(--a-bad);
    color: #2a0606;
    font-family: var(--a-mono);
    font-size: 0.62rem;
    font-style: normal;
    font-weight: 700;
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
    .adm-tabs, .adm-mtop { display: none; }
    .adm-side {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      display: grid;
      grid-auto-rows: max-content;
      gap: 2px;
      padding: 22px 14px;
      border-right: 1px solid var(--a-line);
      background: #07070b;
    }
    .adm-logo { padding: 0 10px 16px; }
    .adm-logo span {
      font-family: var(--a-mono);
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--a-muted);
    }
    .adm-find {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 12px 0 6px;
      padding: 10px 12px;
      border: 1px solid var(--a-line2);
      border-radius: 12px;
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
      font-family: var(--a-mono);
      font-size: 0.7rem;
    }
    .adm-group {
      margin-top: 16px;
      padding: 0 12px 6px;
      font-family: var(--a-mono);
      font-size: 0.64rem;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--a-dim);
    }
    .adm-space {
      display: grid;
      grid-template-columns: 22px 1fr auto;
      align-items: center;
      gap: 12px;
      min-height: 42px;
      padding: 0 12px;
      border-radius: 12px;
      font-size: 0.95rem;
      font-weight: 600;
      color: var(--a-muted);
    }
    .adm-space:hover { background: var(--a-surface); color: var(--a-fg); }
    .adm-space.on { background: rgba(255, 255, 255, 0.07); color: var(--a-fg); }
    .adm-space.on :global(svg) { color: var(--a-accent); }
    .adm-space .adm-badge, .adm-space .adm-live { position: static; }
  }
</style>
