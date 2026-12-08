<script>
  import { clock } from '#lib/shared/admin/stats-utils.js';

  /** Le chat avec le client, tel qu'il est passé pendant la soirée. */
  let { messages } = $props();
</script>

<section class="a-card">
  <h3 class="a-h2">Chat avec le client</h3>
  {#if messages.length}
    <ul>
      {#each messages as m (m.seq)}
        <li class:admin={m.data?.from === 'admin'}><span class="a-muted">{clock(m.t)} · {m.data?.from === 'admin' ? 'admin' : 'client'}</span> « {m.text} »</li>
      {/each}
    </ul>
  {:else}
    <p class="a-muted">Appel sans message.</p>
  {/if}
</section>

<style>
  ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  li + li { border-top: 1px solid var(--a-line); padding-top: 8px; }
  li { overflow-wrap: anywhere; }
  .admin { color: var(--a-muted); }
</style>
