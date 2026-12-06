<script>
  /** Révélation d'une manche jouée sans vidéo : la zone du clip montre le disque et la manche. */
  import RevealDisc from './RevealDisc.svelte';
  import RevealFacts from './RevealFacts.svelte';
  import { artistOf, hue, revealSide } from './revealView.js';

  let { roundEnd } = $props();

  let side = $derived(revealSide(roundEnd.reveal, roundEnd.correctChoiceIndex));
</script>

<div class="ar">
  {#if roundEnd.cover}
    <div class="ar-fond" style:background-image={`url("${roundEnd.cover}")`}></div>
  {:else}
    <div class="ar-fond ar-teinte" style:--h={hue(artistOf(roundEnd.answer))}></div>
  {/if}
  <div class="ar-zone">
    <RevealDisc cover={roundEnd.cover} answer={roundEnd.answer} special={roundEnd.reveal?.special} />
    {#if side}<RevealFacts {side} />{/if}
  </div>
</div>

<style>
  .ar {
    position: absolute;
    inset: 0;
    z-index: 2;
    overflow: hidden;
    background: var(--bg);
    animation: ar-in 0.4s ease;
  }
  .ar-fond {
    position: absolute;
    inset: -60px;
    background-size: cover;
    background-position: center;
    filter: blur(60px) brightness(0.35) saturate(1.3);
  }
  .ar-teinte {
    filter: none;
    background: radial-gradient(60% 80% at 30% 50%, hsl(var(--h) 55% 22% / 0.8), transparent 70%);
  }
  .ar-zone {
    position: relative;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: clamp(24px, 4vw, 64px);
    padding: 0 clamp(24px, 4vw, 64px) 140px;
  }
  @keyframes ar-in {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ar {
      animation: none;
    }
  }
</style>
