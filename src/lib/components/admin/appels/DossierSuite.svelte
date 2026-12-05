<script>
  import { enhance } from '$app/forms';

  /** Suite à donner : brouillon de réponse, enquête, classement. */
  let { call, draft } = $props();

  let open = $state(false);
  let copied = $state(false);
  let text = $state('');
  const enquete = $derived(
    `/incident Salon ${call.code}, appel « Appeler un admin » du ${new Date(call.requestedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} resté sans réponse. Dossier : Admin › Appels, id ${call.id}.`,
  );

  function prepare() {
    text = call.draft ?? draft;
    open = true;
  }
  async function copy() {
    await navigator.clipboard?.writeText(enquete);
    copied = true;
  }
</script>

<section class="a-card">
  <h3 class="a-h2">Suite</h3>
  <div class="a-btns">
    <button class="a-btn" type="button" onclick={prepare}>Préparer une réponse</button>
    <button class="a-btn" type="button" onclick={copy}>{copied ? 'Copié pour /incident' : 'Ouvrir une enquête'}</button>
    <form method="POST" action={call.status === 'classe' ? '?/rouvrir' : '?/classer'} use:enhance>
      <input type="hidden" name="id" value={call.id} />
      <button class="a-btn">{call.status === 'classe' ? 'Remettre à traiter' : 'Classer'}</button>
    </form>
  </div>
  {#if open}
    <form class="draft" method="POST" action="?/draft" use:enhance={() => async ({ update }) => update({ reset: false })}>
      <input type="hidden" name="id" value={call.id} />
      <label class="a-label" for="draft-{call.id}">Brouillon (jamais envoyé tout seul)</label>
      <textarea id="draft-{call.id}" class="a-textarea" name="draft" rows="12" maxlength="4000" bind:value={text}></textarea>
      <button class="a-btn primary">Garder le brouillon</button>
    </form>
  {/if}
  <p class="a-muted note">« Préparer une réponse » rédige un brouillon à partir des faits, que tu relis et envoies toi-même. « Ouvrir une enquête » copie la commande /incident avec le dossier.</p>
</section>

<style>
  .a-btns form { display: contents; }
  .draft { display: grid; gap: 8px; margin-top: 12px; }
  .note { font-size: 0.8rem; margin: 10px 0 0; }
</style>
