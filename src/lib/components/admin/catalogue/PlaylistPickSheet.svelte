<script>
  import { enhance } from '$app/forms';
  import Sheet from '#lib/components/admin/Sheet.svelte';

  /** Choix de la playlist où ajouter les titres choisis. */
  let { open = $bindable(false), ids, onDone } = $props();

  let found = $state([]);
  let phase = $state('idle');
  let result = $state(null);
  let busy = $state(false);
  let timer;

  // Nouvelle sélection : rien de l'envoi d'avant
  $effect(() => {
    if (!open) return;
    found = [];
    phase = 'idle';
    result = null;
  });

  function onSearch(e) {
    clearTimeout(timer);
    const v = e.currentTarget.value.trim();
    if (v.length < 2) {
      found = [];
      phase = 'idle';
      return;
    }
    phase = 'loading';
    timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/search?q=${encodeURIComponent(v)}`);
        if (!r.ok) throw new Error();
        found = (await r.json()).playlists ?? [];
        phase = 'ok';
      } catch {
        phase = 'error';
      }
    }, 250);
  }
  $effect(() => () => clearTimeout(timer));

  const sent = () => {
    busy = true;
    return async ({ result: r, update }) => {
      busy = false;
      result = r.type === 'success' ? r.data : { error: r.data?.error ?? 'Ajout impossible. Réessaie.' };
      if (r.type === 'success' && r.data?.success) onDone();
      await update({ reset: false, invalidateAll: true });
    };
  };
</script>

<Sheet bind:open title="Ajouter {ids.length} titre{ids.length > 1 ? 's' : ''} à une playlist">
  <div class="pick">
    <label class="a-search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <span class="a-sr">Chercher une playlist</span>
      <input type="search" placeholder="Nom de la playlist…" value="" oninput={onSearch} />
    </label>
    {#if phase === 'loading'}<p class="a-muted">Recherche…</p>{/if}
    {#if phase === 'error'}<p class="a-card bad">Recherche impossible pour l'instant. Réessaie.</p>{/if}
    {#if phase === 'ok' && !found.length}<p class="a-muted">Aucune playlist à ce nom.</p>{/if}
    <ul class="a-list">
      {#each found as p (p.id)}
        <li class="a-row">
          <span class="a-row-main">
            <span class="a-row-title">{p.name}</span>
            <span class="a-row-sub">{p.track_count ?? 0} titres{p.is_official ? ' · officielle' : ''}</span>
          </span>
          <form method="POST" action="?/addToPlaylist" use:enhance={sent}>
            <input type="hidden" name="playlist_id" value={p.id} />
            {#each ids as id (id)}<input type="hidden" name="track_id" value={id} />{/each}
            <button class="a-btn" disabled={busy || result?.lot}>Ajouter ici</button>
          </form>
        </li>
      {/each}
    </ul>
    {#if result?.error}
      <p class="a-card bad" role="status">{result.error}</p>
    {:else if result?.lot}
      <p class="a-card good" role="status">{result.lot.added} ajouté{result.lot.added > 1 ? 's' : ''}{result.lot.already ? `, ${result.lot.already} déjà dedans` : ''}.</p>
    {/if}
  </div>
</Sheet>

<style>
  .pick { display: grid; gap: 12px; }
  .pick form { display: contents; }
  .a-btn { min-height: 44px; }
</style>
