<script>
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { pageVue } from '#lib/client/mesure.js';

  // Mesure d'audience anonyme : page vue à chaque navigation, envoi chargé après la page
  afterNavigate(() => pageVue(page.route.id));
  onMount(() => {
    import('#lib/client/mesureEnvoi.js').then((m) => m.demarrer()).catch(() => {});
  });
</script>
