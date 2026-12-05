<script>
  import { phaseSteps } from '#lib/shared/admin/heart.js';

  /** La phase courante, seule allumée, et les deux drapeaux qui la bloquent. */
  let { h } = $props();
</script>

<section class="a-card">
  <h3 class="a-h2">Phase</h3>
  <ol class="steps">
    {#each phaseSteps(h) as s (s.key)}
      <li class:on={s.on} class:done={s.done} aria-current={s.on ? 'step' : undefined}>{s.label}</li>
    {/each}
  </ol>
  <p class="flags">
    <em class="a-tag {h.paused ? 'warn' : ''}">Pause · {h.paused ? 'oui' : 'non'}</em>
    <em class="a-tag {h.outage ? 'bad' : ''}">Panne de musique · {h.outage ? 'oui' : 'non'}</em>
  </p>
</section>

<style>
  .steps { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 10px 0 8px; padding: 0; }
  li { padding: 5px 10px; border: 1px solid var(--a-line); border-radius: 999px; font-size: 0.8rem; color: var(--a-dim); text-transform: uppercase; letter-spacing: 0.04em; }
  li.done { color: var(--a-fg); }
  li.on { background: var(--a-accent); border-color: var(--a-accent); color: #fff; font-weight: 700; }
  .flags { display: flex; gap: 6px; flex-wrap: wrap; margin: 0; }
</style>
