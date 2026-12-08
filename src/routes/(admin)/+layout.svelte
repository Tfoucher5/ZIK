<script>
  import { version } from '$app/environment';
  import { onMount, setContext } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { createClient } from '@supabase/supabase-js';
  import AdminNav from '#lib/components/admin/AdminNav.svelte';
  import SpaceTabs from '#lib/components/admin/nav/SpaceTabs.svelte';
  import CommandPalette from '#lib/components/admin/nav/CommandPalette.svelte';
  import { Palette } from '#lib/components/admin/nav/palette.svelte.js';
  import Mesure from '#lib/components/layout/Mesure.svelte';

  let { data, children } = $props();

  let ready = $state(false);
  let adminToken = $state('');
  let alerts = $state(null);
  let alertsFailed = $state(false);
  let authSub = null;
  let searching = $state(false);
  const palette = new Palette();
  setContext('adminPalette', palette);

  setContext('adminToken', { get token() { return adminToken; } });
  setContext('adminAlerts', { get value() { return alerts; }, refresh: () => loadAlerts() });

  const LOGIN = '/admin/connexion';
  const isLogin = $derived(page.url.pathname === LOGIN);

  async function openSession(token) {
    const r = await fetch('/api/admin/session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return r.ok;
  }

  async function loadAlerts() {
    if (!adminToken) return;
    try {
      const r = await fetch(`/api/admin/alerts?token=${encodeURIComponent(adminToken)}`);
      if (!r.ok) throw new Error(String(r.status));
      alerts = await r.json();
      alertsFailed = false;
    } catch {
      alertsFailed = true;
    }
  }

  onMount(async () => {
    const sb = createClient(data.env.supabaseUrl, data.env.supabaseAnonKey);
    const { data: { session } } = await sb.auth.getSession();

    if (!session?.user) { goto('/'); return; }

    const { data: profile } = await sb
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    if (profile?.role !== 'super_admin') { goto('/'); return; }

    adminToken = session.access_token;
    if (!(await openSession(adminToken))) { goto('/'); return; }

    if (isLogin) {
      const next = page.url.searchParams.get('next') ?? '';
      await goto(next.startsWith('/admin') ? next : '/admin', { replace: true, refreshAll: true });
    }
    ready = true;

    // Supabase fait tourner l'access_token toutes les heures environ. Sans
    // écouter ce renouvellement, un onglet admin resté ouvert continue
    // d'envoyer un jeton mort et toutes les requêtes tombent en 403.
    authSub = sb.auth.onAuthStateChange((_event, s) => {
      if (s?.access_token && s.access_token !== adminToken) {
        adminToken = s.access_token;
        openSession(adminToken);
      }
    }).data;
  });

  $effect(() => () => authSub?.subscription?.unsubscribe());

  $effect(() => {
    if (!ready) return;
    loadAlerts();
    const id = setInterval(loadAlerts, 60_000);
    return () => clearInterval(id);
  });

  // L'admin est conçue en sombre : on ignore le thème choisi dans les paramètres
  $effect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    return () => document.documentElement.setAttribute('data-theme', localStorage.getItem('zik_theme') || 'dark');
  });
</script>

<svelte:head>
  <title>ZIK Admin</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#050507">
  {#each ["blocks", "tags", "layout"] as f (f)}<link rel="stylesheet" href="/css/admin/{f}.css?v={version}">{/each}
</svelte:head>

<Mesure />

{#if !ready}
  <p class="adm-wait">Connexion à l'admin…</p>
{:else if !isLogin}
<div class="adm-root">
  <AdminNav {alerts} {alertsFailed} onSearch={() => (searching = true)} />
  <CommandPalette {palette} bind:open={searching} />

  <main class="adm-main">
    <SpaceTabs />
    {@render children()}
  </main>
</div>
{/if}

<style>
  :global(*, *::before, *::after) { box-sizing: border-box; margin: 0; padding: 0; }
  :global(body) {
    background: #050507;
    color: #d6d7e4;
    font-family: 'Barlow', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  :global(a) { text-decoration: none; color: inherit; }

  .adm-root {
    --a-bg: #050507;
    --a-surface: #0b0b12;
    --a-surface2: #14141f;
    --a-line: rgba(255, 255, 255, 0.08);
    --a-line2: rgba(255, 255, 255, 0.16);
    --a-fg: #fafafa;
    --a-muted: #a3a6ba;
    --a-dim: #6e7088;
    --a-accent: #ff00ff;
    --a-accent-soft: rgba(255, 0, 255, 0.14);
    --a-accent-tint: #ff9cf7;
    --a-cyan: #2fb8ff;
    --a-violet: #7b5cff;
    --a-good: #3ddc84;
    --a-warn: #ffb347;
    --a-bad: #f87171;
    --a-good-soft: rgba(61, 220, 132, 0.1);
    --a-warn-soft: rgba(255, 179, 71, 0.1);
    --a-bad-soft: rgba(248, 113, 113, 0.11);
    --a-grad: linear-gradient(90deg, #7b5cff, #ff00ff);
    --a-edge: linear-gradient(170deg, rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.025));
    --a-screen: radial-gradient(90% 80% at 30% 0%, #1b0a20, #060608 70%);
    --a-bezel: #121219;
    --a-display: 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif;
    --a-mono: 'JetBrains Mono', ui-monospace, monospace;
    --a-tabs-h: 64px;
    min-height: 100vh;
  }

  .adm-wait { padding: 40vh 16px 0; text-align: center; color: #a3a6ba; }

  .adm-main {
    padding: 0 16px calc(var(--a-tabs-h) + 24px + env(safe-area-inset-bottom, 0px));
    width: 100%;
    max-width: 1400px;
    margin: 0 auto;
    min-width: 0;
  }
  /* Écrans pas encore refaits : ils n'ont pas leur propre en-tête */
  .adm-main > :global(:first-child:not(.adm-page):not(.adm-subnav)) { margin-top: 24px; }

  @media (min-width: 900px) {
    .adm-root {
      --a-tabs-h: 0px;
      display: grid;
      grid-template-columns: 230px minmax(0, 1fr);
    }
    .adm-main { padding: 0 28px 32px; }
  }
</style>
