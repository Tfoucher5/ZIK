<script>
  import Mesure from '#lib/components/layout/Mesure.svelte';

  let { children } = $props();
</script>

<Mesure />
{@render children()}
