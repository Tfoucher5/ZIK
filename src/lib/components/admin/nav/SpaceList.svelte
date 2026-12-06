<script>
  import { ADMIN_SPACES } from '#lib/data/adminSpaces.js';
  import SpaceIcon from './SpaceIcon.svelte';

  /** Les 9 espaces, chacun avec sa question (page Chercher). */
</script>

<ul class="spaces">
  {#each ADMIN_SPACES as s (s.id)}
    <li>
      <a href={s.pages[0][0]}>
        <SpaceIcon name={s.id} />
        <span class="a-row-main">
          <span class="a-row-title">{s.label}</span>
          <span class="a-row-sub">« {s.question} »</span>
        </span>
        <span class="a-muted" aria-hidden="true">›</span>
      </a>
    </li>
  {/each}
</ul>

<style>
  .spaces { list-style: none; border: 1px solid var(--a-line); border-radius: 14px; background: var(--a-surface); overflow: hidden; }
  li + li { border-top: 1px solid var(--a-line); }
  a { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 14px; color: var(--a-muted); }
  a:hover { background: var(--a-surface2); }
  @media (min-width: 900px) {
    .spaces { display: grid; grid-template-columns: 1fr 1fr; }
    li + li { border-top: 0; }
    li { border-bottom: 1px solid var(--a-line); }
    li:nth-child(odd) { border-right: 1px solid var(--a-line); }
  }
</style>
