<script>
  /** Pochette du titre, ou pochette générée (initiales de l'artiste) si elle manque ou ne charge pas. */
  import { artistOf, hue, initials } from './revealView.js';

  let { cover = null, answer = '', big = false } = $props();

  let broken = $state(false);
  let artist = $derived(artistOf(answer));
</script>

{#if cover && !broken}
  <img class="ca" src={cover} alt="" onerror={() => (broken = true)}>
{:else}
  <div class="ca ca-gen" class:big style:--h={hue(artist)}>
    <b>{initials(artist)}</b>
    {#if big}<small>{artist}</small>{/if}
  </div>
{/if}

<style>
  .ca {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .ca-gen {
    position: relative;
    display: grid;
    place-items: center;
    container-type: size;
    background: linear-gradient(150deg, hsl(var(--h) 55% 24%), hsl(calc(var(--h) + 60) 60% 15%));
  }
  .ca-gen b {
    font: 900 50cqh / 0.8 var(--s-cond);
    color: rgb(255 255 255 / 0.92);
  }
  .ca-gen small {
    position: absolute;
    left: 8%;
    right: 8%;
    bottom: 7%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font: 700 6cqh / 1 var(--s-mono);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: rgb(255 255 255 / 0.8);
  }
</style>
