<script>
  import { listSub, listTag } from '#lib/shared/admin/heart.js';

  /** Les salons ouverts, ceux qui appellent en tête. */
  let { salons, selCode } = $props();
</script>

<section class="list">
  <h2 class="a-h2">Salons ouverts <span class="a-muted">{salons.length}</span></h2>
  {#if salons.length}
    <ul class="a-list">
      {#each salons as s (s.code)}
        {@const tag = listTag(s)}
        <li>
          <a class="a-row" class:on={s.code === selCode} href="?code={s.code}" aria-current={s.code === selCode ? 'true' : undefined}>
            <span class="a-row-main">
              <span class="a-row-title code">{s.code}{#if s.pro} <em class="a-tag accent">Pro</em>{/if}</span>
              <span class="a-row-sub">{listSub(s)}</span>
            </span>
            <em class="a-tag {tag.tone}">{tag.label}</em>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="a-card a-empty">Aucun salon ouvert.</p>
  {/if}
</section>

<style>
  .list { display: grid; gap: 10px; align-content: start; }
  .list h2 { display: flex; justify-content: space-between; margin: 0; }
  .on { border-color: var(--a-dim); background: var(--a-surface2); }
  .code { font-family: ui-monospace, monospace; letter-spacing: 0.08em; }
</style>
