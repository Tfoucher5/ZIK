<script>
  import { clock } from '#lib/shared/admin/stats-utils.js';
  import { span } from '#lib/shared/admin/heart.js';

  /** Les minuteurs armés du salon, avec leur échéance quand elle est connue. */
  let { timers, now } = $props();
</script>

<section class="a-card">
  <h3 class="a-h2">Minuteurs en attente</h3>
  <ul>
    {#each timers as t (t.label)}
      <li><span>{t.label}</span><span class="v">{t.at ? `${clock(t.at, true)} · ${span(t.at - now)}` : 'armé'}</span></li>
    {:else}
      <li><span>Aucun minuteur</span><span class="v">—</span></li>
    {/each}
  </ul>
</section>

<style>
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
  li { display: flex; justify-content: space-between; gap: 10px; font-size: 0.9rem; }
  li + li { border-top: 1px solid var(--a-line); padding-top: 8px; }
  .v { font-family: ui-monospace, monospace; font-size: 0.85rem; white-space: nowrap; }
</style>
