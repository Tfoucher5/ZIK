<script>
  import { clock } from '#lib/shared/admin/stats-utils.js';

  /** Frise de la soirée : manches, reconnexions, appel, heure gardée avant. */
  let { line, callAt } = $props();
</script>

<section class="a-card">
  <h3 class="a-h2">Le journal, de {clock(line.start)} à {clock(line.end)}</h3>
  <p class="legend a-muted"><i class="m"></i>manches <i class="r"></i>reconnexions <i class="c"></i>appel</p>
  <div class="frise" role="img" aria-label="Frise de la soirée, appel à {clock(callAt)}">
    <span class="flag" style:left="{line.call}%">Appel {clock(callAt)}</span>
    <div class="track">
      {#each line.rounds as r, i (i)}<span class="round" style:left="{r.left}%" style:width="{r.width}%"></span>{/each}
    </div>
    <div class="track ticks">
      {#each line.ticks as x, i (i)}<span class="tick" style:left="{x}%"></span>{/each}
    </div>
    <span class="call" style:left="{line.call}%"></span>
    <span class="keep" style:left="{line.keep}%" style:width="{line.call - line.keep}%">60 min gardées avant l'appel</span>
  </div>
</section>

<style>
  .legend { display: flex; gap: 12px; align-items: center; font-size: 0.8rem; margin: 4px 0 12px; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: -6px; }
  .m, .round { background: var(--a-dim); }
  .r, .tick { background: var(--a-warn); }
  .c { background: var(--a-accent); }
  .frise { position: relative; padding: 30px 0 26px; }
  .track { position: relative; height: 18px; border-radius: 4px; background: var(--a-surface2); }
  .ticks { margin-top: 10px; }
  .round { position: absolute; top: 0; bottom: 0; border-radius: 3px; }
  .tick { position: absolute; top: 2px; bottom: 2px; width: 2px; }
  .call { position: absolute; top: 24px; bottom: 22px; width: 2px; background: var(--a-accent); }
  .flag { position: absolute; top: 0; transform: translateX(-50%); padding: 1px 8px; border-radius: 99px; border: 1px solid var(--a-accent); background: var(--a-accent-soft); color: var(--a-fg); font-size: 0.75rem; white-space: nowrap; }
  .keep { position: absolute; bottom: 0; min-width: 0; padding-top: 4px; border-top: 1px solid var(--a-dim); color: var(--a-dim); font-size: 0.72rem; white-space: nowrap; overflow: hidden; }
</style>
