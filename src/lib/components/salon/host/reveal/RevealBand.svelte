<script>
  /** Bandeau du bas à la révélation : pochette, réponse, le plus rapide et la série. */
  import CoverArt from './CoverArt.svelte';
  import { bandKicker, bandStats } from './revealView.js';

  let { roundEnd, clip = false } = $props();
</script>

<div class="sh-reveal">
  <div class="sh-reveal-cover"><CoverArt cover={roundEnd.cover} answer={roundEnd.answer} /></div>
  <div class="sh-reveal-txt">
    <p class="sx-kicker">{bandKicker(roundEnd)}</p>
    <div class="sh-reveal-answer">{roundEnd.work?.value ?? roundEnd.answer}</div>
    {#if roundEnd.work}
      <div class="sh-reveal-feat">{roundEnd.answer}</div>
    {/if}
    {#if roundEnd.featArtists?.length}
      <div class="sh-reveal-feat">feat. {roundEnd.featArtists.join(', ')}</div>
    {/if}
  </div>
  {#each bandStats(roundEnd.reveal, roundEnd.firstFinder, { clip }) as stat (stat.label)}
    <div class="sh-reveal-first">{stat.label}<b>{stat.value}</b></div>
  {/each}
</div>
