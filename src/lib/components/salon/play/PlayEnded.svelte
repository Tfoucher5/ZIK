<script>
  /** Téléphone quand l'hôte a fermé la soirée : merci, sa place, l'invitation devant. */
  import PlayTop from './PlayTop.svelte';
  import InviteCard from './InviteCard.svelte';
  import { endedLine } from './endView.js';

  let { p } = $props();

  const line = $derived(endedLine(p));

  function other() {
    p.ended = false;
    p.joinError = '';
  }
</script>

<main class="sp">
  <div class="sp-body fin">
    <PlayTop username={p.username} code={p.code} />
    <section>
      <p class="k">Soirée terminée</p>
      <h1>Merci d'avoir joué</h1>
      {#if line}<p class="ligne">{line}</p>{/if}
    </section>
    {#if p.invite}<InviteCard code={p.code} big />{/if}
    <button type="button" class="autre" onclick={other}>Rejoindre une autre soirée</button>
  </div>
</main>

<style>
  .fin {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .k {
    font-family: var(--s-mono);
    font-size: 12px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--mid);
  }
  h1 {
    margin-top: 6px;
    font-family: var(--s-cond);
    font-weight: 900;
    font-size: 34px;
    line-height: 1;
    text-transform: uppercase;
  }
  .ligne {
    margin-top: 8px;
    font-size: 14px;
    color: var(--mid);
  }
  .autre {
    margin-top: auto;
    min-height: 56px;
    border: 0;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.08);
    box-shadow: inset 0 0 0 1px var(--border2);
    color: var(--text);
    font-family: var(--s-cond);
    font-weight: 800;
    font-size: 17px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .autre:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
</style>
