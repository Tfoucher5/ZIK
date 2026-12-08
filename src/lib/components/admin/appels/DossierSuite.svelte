<script>
  import { enhance } from '$app/forms';

  /** Suite à donner : brouillon de réponse, enquête, classement. */
  let { call, draft, enquete } = $props();

  let open = $state(false);
  let copied = $state(null);
  let saved = $state('');
  let text = $state('');

  function prepare() {
    text = call.draft ?? draft;
    open = true;
  }
  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(enquete);
      copied = true;
    } catch {
      copied = false;
    }
  }
</script>

<section class="a-card">
  <h3 class="a-h2">Suite</h3>
  <div class="a-btns">
    <button class="a-btn" type="button" onclick={prepare}>Préparer une réponse</button>
    <button class="a-btn" type="button" onclick={copyCommand}>{copied ? 'Copié pour /incident' : 'Ouvrir une enquête'}</button>
    <form method="POST" action={call.status === 'classe' ? '?/rouvrir' : '?/classer'} use:enhance>
      <input type="hidden" name="id" value={call.id} />
      <button class="a-btn">{call.status === 'classe' ? 'Remettre à traiter' : 'Classer'}</button>
    </form>
  </div>
  {#if open}
    <form class="draft" method="POST" action="?/draft" use:enhance={() => async ({ result, update }) => {
      await update({ reset: false });
      saved = result.type === 'success' ? 'Brouillon gardé.' : '';
    }}>
      <input type="hidden" name="id" value={call.id} />
      <label class="a-label" for="draft-{call.id}">Brouillon (jamais envoyé tout seul)</label>
      <textarea id="draft-{call.id}" class="a-textarea" name="draft" rows="12" maxlength="4000" bind:value={text} oninput={() => (saved = '')}></textarea>
      <button class="a-btn">Garder le brouillon</button>
      {#if saved}<p class="a-muted" role="status">{saved}</p>{/if}
    </form>
  {/if}
  {#if copied === false}<p class="cmd">Copie impossible, la commande à copier : {enquete}</p>{/if}
  <p class="a-muted note">« Préparer une réponse » rédige un brouillon à partir des faits, que tu relis et envoies toi-même. « Ouvrir une enquête » copie la commande /incident avec le dossier.</p>
</section>

<style>
  .a-btns form { display: contents; }
  .draft { display: grid; gap: 8px; margin-top: 12px; }
  .cmd { margin-top: 10px; font-family: ui-monospace, monospace; font-size: 0.8rem; overflow-wrap: anywhere; user-select: all; }
  .note { font-size: 0.8rem; margin: 10px 0 0; }
</style>
