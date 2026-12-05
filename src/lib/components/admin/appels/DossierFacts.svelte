<script>
  /** Ce que le journal montre : faits calculés, pas devinés. */
  let { facts } = $props();
</script>

<section class="a-card">
  <div class="head"><h3 class="a-h2">Ce que le journal montre</h3><span class="a-muted">calculé, pas deviné</span></div>
  <ul>
    {#each facts as f (f.tag)}
      <li><em class="a-tag {f.tone}">{f.tag}</em><span>{f.text}</span></li>
    {/each}
  </ul>
</section>

<style>
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .head h3 { margin: 0; }
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 10px; }
  li { display: grid; gap: 6px; align-items: start; }
  li + li { border-top: 1px solid var(--a-line); padding-top: 10px; }
  em { justify-self: start; }
  @media (min-width: 700px) { li { grid-template-columns: 90px 1fr; } }
</style>
