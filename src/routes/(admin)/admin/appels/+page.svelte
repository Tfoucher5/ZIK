<script>
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import CallList from '#lib/components/admin/appels/CallList.svelte';
  import Dossier from '#lib/components/admin/appels/Dossier.svelte';

  let { data, form } = $props();
</script>

<div class="adm-page">
  <PageHeader title="Appels" />
  <div class="a-stack">
    {#if data.error}<p class="a-card bad a-err" role="alert">{data.error}</p>{/if}
    {#if form?.error}<p class="a-card bad a-err" role="alert">{form.error}</p>{/if}
    <div class="a-cols appels">
      <div class="list"><CallList calls={data.calls} selId={data.dossier?.call.id} /></div>
      {#if data.dossier}
        <Dossier {...data.dossier} />
      {:else if data.missing}
        <p class="a-card a-empty">Dossier introuvable : il a peut-être dépassé ses 90 jours.</p>
      {:else if !data.error}
        <p class="a-card a-empty">Aucun appel pour l'instant. Chaque « Appeler un admin » d'un salon ouvre ici un dossier.</p>
      {/if}
    </div>
  </div>
</div>

<style>
  .list { display: grid; gap: 10px; align-content: start; }
  @media (min-width: 1100px) {
    .a-cols.appels { grid-template-columns: 320px minmax(0, 1fr); }
    .list { position: sticky; top: 80px; }
  }
</style>
