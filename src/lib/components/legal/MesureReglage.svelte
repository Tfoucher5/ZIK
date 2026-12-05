<script>
  import { onMount } from 'svelte';
  import { mesureCoupee } from '#lib/client/mesure.js';
  import { opposer } from '#lib/client/mesureEnvoi.js';

  let active = $state(true);
  onMount(() => (active = !mesureCoupee()));

  function changer(e) {
    active = e.currentTarget.checked;
    opposer(!active);
  }
</script>

<label class="mesure-reglage">
  <input type="checkbox" checked={active} onchange={changer} />
  <span>{active ? 'Mesure d’audience anonyme activée sur ce navigateur' : 'Mesure d’audience coupée sur ce navigateur'}</span>
</label>

<style>
  .mesure-reglage {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    font-size: 0.9rem;
    color: var(--text);
    cursor: pointer;
  }
  .mesure-reglage input { width: 20px; height: 20px; accent-color: var(--accent); }
</style>
