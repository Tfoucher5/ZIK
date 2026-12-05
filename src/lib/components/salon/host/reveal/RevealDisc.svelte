<script>
  /** Le disque sort de la pochette et tourne pendant que l'extrait repart du début. */
  import CoverArt from './CoverArt.svelte';
  import { artistOf, hue, sticker } from './revealView.js';

  let { cover = null, answer = '', special = null } = $props();

  let h = $derived(hue(artistOf(answer)));
  let stick = $derived(sticker(special));
</script>

<div class="rd" style:--h={h}>
  <div class="rd-vinyl" aria-hidden="true">
    <div class="rd-spin" class:fast={special === 'flash'}>
      <div class="rd-label">{#if cover}<img src={cover} alt="">{/if}</div>
    </div>
  </div>
  <div class="rd-sleeve">
    <CoverArt {cover} {answer} big />
  </div>
  {#if stick}<div class="rd-sticker">{stick.big}<small>{stick.small}</small></div>{/if}
</div>

<style>
  .rd {
    --size: min(440px, 42vh, 30vw);
    position: relative;
    flex: none;
    width: var(--size);
    height: var(--size);
    margin-right: calc(var(--size) * 0.4);
  }
  .rd-sleeve {
    position: absolute;
    inset: 0;
    z-index: 2;
    overflow: hidden;
    border-radius: 10px;
    box-shadow: 0 40px 90px -30px #000;
    animation: rd-in 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .rd-vinyl {
    position: absolute;
    inset: 4%;
    z-index: 1;
    border-radius: 50%;
    background:
      radial-gradient(circle, transparent 0 30%, rgb(255 255 255 / 0.05) 30.5% 31%, transparent 31.5% 39%, rgb(255 255 255 / 0.04) 39.5% 40%, transparent 40.5% 52%, rgb(255 255 255 / 0.05) 52.5% 53%, transparent 53.5% 66%, rgb(255 255 255 / 0.04) 66.5% 67%, transparent 67.5%),
      radial-gradient(circle, #1c1c22, #08080b 70%);
    box-shadow: 0 30px 70px -20px #000;
    transform: translateX(46%);
    animation: rd-out 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) 0.35s both;
  }
  .rd-vinyl::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: linear-gradient(125deg, rgb(255 255 255 / 0.1), transparent 35%, transparent 65%, rgb(255 255 255 / 0.06));
  }
  .rd-spin {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    animation: rd-turn 1.9s linear infinite;
  }
  .rd-spin.fast {
    animation-duration: 0.9s;
  }
  .rd-label {
    position: absolute;
    inset: 34%;
    overflow: hidden;
    border-radius: 50%;
    background: linear-gradient(150deg, hsl(var(--h) 55% 30%), hsl(calc(var(--h) + 60) 60% 20%));
  }
  .rd-label img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .rd-label::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 8%;
    height: 8%;
    border-radius: 50%;
    background: #050507;
    transform: translate(-50%, -50%);
  }
  .rd-sticker {
    position: absolute;
    right: -5%;
    top: -5%;
    z-index: 3;
    width: 30%;
    height: 30%;
    display: grid;
    place-content: center;
    text-align: center;
    border-radius: 50%;
    background: var(--text);
    color: #000;
    font: 900 calc(var(--size) * 0.12) / 1 var(--s-cond);
    box-shadow: 0 16px 40px -12px #000;
    transform: rotate(12deg);
    animation: rd-stick 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) 1.3s both;
  }
  .rd-sticker small {
    margin-top: 2px;
    font: 700 calc(var(--size) * 0.036) / 1 var(--s-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  @keyframes rd-in {
    from {
      opacity: 0;
      transform: translateY(40px) scale(0.94);
    }
  }
  @keyframes rd-out {
    from {
      transform: none;
    }
  }
  @keyframes rd-turn {
    to {
      transform: rotate(1turn);
    }
  }
  @keyframes rd-stick {
    from {
      opacity: 0;
      transform: rotate(12deg) scale(0.4);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .rd-sleeve,
    .rd-vinyl,
    .rd-spin,
    .rd-sticker {
      animation: none;
    }
  }
</style>
