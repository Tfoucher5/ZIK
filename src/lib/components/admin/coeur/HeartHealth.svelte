<script>
  import { ago } from '#lib/shared/admin/stats-utils.js';

  /** Santé du serveur vue d'ici : journal et sondes. */
  let { health } = $props();

  const rows = $derived([
    {
      k: 'Dernier lot du journal',
      v: !health.lastFlushAt
        ? 'pas encore écrit'
        : health.now - health.lastFlushAt < 60_000
          ? `il y a ${Math.round((health.now - health.lastFlushAt) / 1000)} s`
          : ago(health.lastFlushAt, health.now),
      tone: health.lastError ? 'bad' : '',
    },
    { k: 'Événements en attente', v: String(health.queued), tone: health.queued > 1000 ? 'warn' : '' },
    { k: 'Événements perdus', v: String(health.dropped), tone: health.dropped ? 'warn' : '' },
    {
      k: 'Sondes',
      v: health.probes ? `${health.probesOk}/${health.probes} OK` : 'pas encore lancées',
      tone: !health.probes ? '' : health.probesOk < health.probes ? 'warn' : 'good',
    },
  ]);
</script>

<section class="a-card">
  <h3 class="a-h2">Santé</h3>
  <ul>
    {#each rows as r (r.k)}
      <li><span>{r.k}</span><span class="v {r.tone}">{r.v}</span></li>
    {/each}
  </ul>
  {#if health.lastError}<p class="err">Écriture du journal : {health.lastError}</p>{/if}
  <a class="a-muted more" href="/admin/statut">Détail des sondes</a>
</section>

<style>
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
  li { display: flex; justify-content: space-between; gap: 10px; font-size: 0.9rem; }
  li + li { border-top: 1px solid var(--a-line); padding-top: 8px; }
  .v { font-family: ui-monospace, monospace; font-size: 0.85rem; white-space: nowrap; }
  .good { color: var(--a-good); }
  .warn { color: var(--a-warn); }
  .bad, .err { color: var(--a-bad); }
  .err { font-size: 0.82rem; overflow-wrap: anywhere; margin: 10px 0 0; }
  .more { display: inline-block; margin-top: 10px; font-size: 0.82rem; }
</style>
