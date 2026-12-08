<script>
  /** À droite du disque : votes (QCM), buzz gagnant, ou combien ont trouvé. */
  let { side } = $props();
</script>

<div class="rf">
  <p class="sx-kicker">{side.kicker}</p>
  {#if side.kind === 'votes'}
    <div class="rf-votes">
      {#each side.rows as row, i (i)}
        <div class="sx-choice c{i} {row.right ? 'reveal-correct' : 'reveal-neutral'}">
          <span class="sx-shape"></span>{row.label}<b>{row.n}</b>
        </div>
      {/each}
    </div>
  {:else if side.kind === 'buzz'}
    <div class="rf-name">{side.name}</div>
    <div class="rf-stamp">{side.stamp}</div>
  {:else}
    <div class="rf-big">{side.n}<small>/ {side.of}</small></div>
  {/if}
  {#if side.note}<p class="rf-note">{side.note}</p>{/if}
</div>

<style>
  .rf {
    flex: 0 1 520px;
    min-width: 0;
    animation: rf-in 0.5s ease 0.9s both;
  }
  .rf .sx-kicker {
    font-size: clamp(0.9rem, 1.3vw, 1.3rem);
  }
  .rf-big {
    margin-top: 12px;
    font: 900 clamp(5rem, 9vw, 8rem) / 0.86 var(--s-cond);
    font-variant-numeric: tabular-nums;
  }
  .rf-big small {
    margin-left: 10px;
    font: 700 0.33em / 1 var(--s-cond);
    color: var(--mid);
  }
  .rf-name {
    margin-top: 10px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: 900 clamp(3.5rem, 7vw, 6.5rem) / 0.9 var(--s-cond);
    text-transform: uppercase;
  }
  .rf-stamp {
    display: inline-block;
    margin-top: 18px;
    padding: 10px 18px;
    border: 3px solid var(--success);
    border-radius: 10px;
    color: var(--success);
    font: 800 clamp(1.4rem, 2vw, 2rem) / 1 var(--s-cond);
    text-transform: uppercase;
    transform: rotate(-4deg);
  }
  .rf-note {
    margin-top: 14px;
    font-size: clamp(1.1rem, 1.6vw, 1.6rem);
    line-height: 1.35;
    color: var(--mid);
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  .rf-votes {
    display: grid;
    gap: 12px;
    margin-top: 10px;
  }
  .rf-votes .sx-choice {
    font: 800 clamp(1.2rem, 2vw, 1.9rem) / 1.1 var(--s-cond);
    text-transform: uppercase;
  }
  .rf-votes .sx-choice b {
    margin-left: auto;
    font-family: var(--s-mono);
  }
  .rf-votes .reveal-correct b::before {
    content: '✓ ';
  }
  @keyframes rf-in {
    from {
      opacity: 0;
      transform: translateY(16px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .rf {
      animation: none;
    }
  }
</style>
