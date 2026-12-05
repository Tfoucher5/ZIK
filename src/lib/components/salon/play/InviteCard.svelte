<script>
  /** Carte « Organiser ma soirée » : calme sous le classement, ou action principale quand la soirée est finie. */
  import { onMount } from 'svelte';
  import { mesure } from '#lib/client/mesure.js';
  import { FREE_MAX_PLAYERS } from '#lib/data/proPlans.js';
  import { inviteHref } from './endView.js';

  let { code, big = false } = $props();

  const href = $derived(inviteHref(code));
  let copied = $state(false);

  onMount(() => mesure('invitation_vue', { ecran: big ? 'fin_soiree' : 'fin_partie' }));

  // Partage du téléphone (messages, notes), sans demander d'e-mail
  async function later() {
    const url = new URL(href, location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Organiser un blind test avec ZIK', url });
      } catch {
        /* partage annulé */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      /* presse-papiers refusé */
    }
  }
</script>

<section class="inv" class:big>
  {#if big}
    <h2>À toi d'organiser la prochaine</h2>
    <p>La TV diffuse, chacun joue sur son téléphone. Gratuit jusqu'à {FREE_MAX_PLAYERS}&nbsp;joueurs.</p>
  {:else}
    <h2>Ça t'a plu ? Lance la tienne</h2>
    <p>Ta TV, tes amis, tes playlists. 2 minutes.</p>
  {/if}
  <a class="go" {href} data-mesure={big ? 'organiser_fin_soiree' : 'organiser_fin_partie'}>Organiser ma soirée</a>
  {#if big}
    <button type="button" class="later" onclick={later}>{copied ? 'Lien copié' : "M'envoyer le lien pour plus tard"}</button>
  {/if}
</section>

<style>
  .inv {
    display: grid;
    gap: 8px;
    padding: 14px;
    border: 1px solid var(--border2);
    border-radius: 14px;
  }
  h2 {
    font-family: var(--s-cond);
    font-weight: 800;
    font-size: 20px;
    line-height: 1.1;
    text-transform: uppercase;
  }
  .big h2 {
    font-size: 24px;
  }
  p {
    font-size: 14px;
    color: var(--mid);
  }
  .go {
    display: grid;
    place-items: center;
    min-height: 48px;
    margin-top: 4px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.08);
    box-shadow: inset 0 0 0 1px var(--border2);
    color: var(--text);
    font-family: var(--s-cond);
    font-weight: 800;
    font-size: 17px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    text-decoration: none;
  }
  .big .go {
    min-height: 56px;
    background: var(--accent);
    box-shadow: none;
    color: #000;
  }
  .later {
    justify-self: center;
    min-height: 44px;
    padding: 0 8px;
    background: none;
    border: 0;
    color: var(--text);
    font: inherit;
    font-size: 14px;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .go:focus-visible,
  .later:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
</style>
