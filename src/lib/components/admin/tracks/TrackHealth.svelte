<script>
  /** Santé d'un titre pour ZIK Soirée : toujours un mot avec la pastille. */
  let { t } = $props();

  const SOUND = {
    ok: ['good', 'Extrait OK'],
    video: ['warn', 'Vidéo seule'],
    none: ['bad', 'Pas de son'],
  };
  const sound = $derived(t.sound === 'reported' ? ['warn', `Signalé ×${t.open_issues}`] : SOUND[t.sound]);
</script>

<span class="h {sound[0]}"><i aria-hidden="true"></i>{sound[1]}</span>

<style>
  .h { display: inline-flex; align-items: center; gap: 6px; font-size: 0.86rem; font-weight: 600; white-space: nowrap; }
  i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
  .good { color: var(--a-good); }
  .warn { color: var(--a-warn); }
  .bad { color: var(--a-bad); }
</style>
