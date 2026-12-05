<section class="a-card keys" aria-label="Raccourcis clavier">
  <h3 class="a-h2">Clavier</h3>
  <dl>
    <dt><kbd>1</kbd>…<kbd>6</kbd></dt><dd>choisir et écouter</dd>
    <dt><kbd>Espace</kbd></dt><dd>écouter depuis 0:00, arrêter</dd>
    <dt><kbd>↵</kbd></dt><dd>valider et suivant</dd>
    <dt><kbd>S</kbd> <kbd>I</kbd></dt><dd>passer, ignorer jusqu'à la prochaine recherche</dd>
    <dt><kbd>Ctrl</kbd> <kbd>Z</kbd></dt><dd>annuler le dernier</dd>
  </dl>
</section>

<style>
  .keys { display: none; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; margin: 0; align-items: center; }
  dd { margin: 0; color: var(--a-muted); }
  kbd { padding: 2px 6px; border: 1px solid var(--a-line); border-radius: 5px; font-size: 0.85em; }
  @media (min-width: 1024px) and (hover: hover) { .keys { display: block; } }
</style>
