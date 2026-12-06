<script>
  /** Haut de la création. Arrivée depuis l'invitation d'une soirée : neutre, jamais le nom de l'hôte ni du lieu. */
  let { fromParty = false, shared = false } = $props();
</script>

{#if fromParty}
  <span class="label"><i></i>Après ta partie</span>
  <h1>À toi d'organiser <span class="mag">la&nbsp;prochaine.</span></h1>
  <p class="lead">
    Tu sors d'une partie de blind test. La TV diffuse la musique et le classement, chacun répond sur son téléphone.
    {#if shared}Les playlists de ce soir sont cochées : l'hôte les a partagées.{/if}
  </p>
{:else}
  <span class="label"><i></i>Créer une soirée</span>
  <h1>Ce soir,<br>c'est <span class="mag">blind&nbsp;test.</span></h1>
  <p class="lead">Choisis la musique, affiche le code sur la TV, tout le monde joue sur son téléphone.</p>
{/if}

<style>
  h1 {
    font-weight: 900;
    font-size: clamp(3rem, 15vw, 6rem);
    line-height: 0.84;
    letter-spacing: -0.015em;
  }
  .mag {
    background: linear-gradient(90deg, #ff00ff, #ff8af5, #ff00ff);
    background-size: 200% 100%;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: sheen 6s linear infinite;
  }
  @keyframes sheen {
    to { background-position: -200% 0; }
  }
  .lead { max-width: 32em; font-size: 1.08rem; line-height: 1.5; color: var(--muted); }

  @media (min-width: 900px) {
    h1 { font-size: clamp(3rem, 5vw, 5rem); }
    .lead { font-size: 1.2rem; }
  }
</style>
