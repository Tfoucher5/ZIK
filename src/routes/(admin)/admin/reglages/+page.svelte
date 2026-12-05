<script>
  import { enhance } from '$app/forms';
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import { getContext, onMount } from 'svelte';
  import { push, initPush, enablePush, disablePush } from '#lib/client/push.svelte.js';
  import { ago } from '#lib/shared/admin/stats-utils.js';
  import { describeDevice } from '#lib/shared/admin/reports.js';

  let { data, form } = $props();

  let maintEnabled = $derived(data.maintenance?.enabled ?? false);
  let maintMessage = $derived(data.maintenance?.message ?? '');
  let busy = $state('');
  let confirmSend = $state(false);
  let confirmNotice = $state(false);
  let noticeText = $derived(data.notice);
  let title = $state('');
  let body = $state('');
  let url = $state('');

  const tokenCtx = getContext('adminToken');
  const getToken = async () => tokenCtx.token;
  let pushError = $state('');
  onMount(() => { initPush(getToken).catch(() => {}); });

  async function togglePush() {
    pushError = '';
    try {
      if (push.subscribed) await disablePush();
      else await enablePush(getToken);
      if (push.permission === 'denied') pushError = 'Notifications bloquées : autorise-les dans les réglages du navigateur pour zik-music.fr.';
    } catch (e) {
      pushError = e.message;
    }
  }

  const submit = (name) => () => {
    busy = name;
    return async ({ update }) => {
      await update({ reset: false });
      busy = '';
      confirmSend = false;
      confirmNotice = false;
    };
  };

  // Entrée ne publie pas : le bouton par défaut du formulaire peut être « Retirer »
  const noEnter = (e) => { if (e.key === 'Enter') e.preventDefault(); };
</script>

<div class="adm-page">
  <PageHeader title="Réglages" />

  <div class="a-stack">
    <h2 class="a-h2">Alertes sur mon téléphone</h2>
    <section class="a-card grid">
      <p class="a-muted small">Les évènements importants arrivent en notification sur cet appareil, même site fermé. Active-les sur chaque téléphone ou ordinateur où tu veux les recevoir.</p>
      {#if !data.alerts.ready}
        <p class="a-err">Le serveur n'a pas les clés VAPID (PUBLIC_VAPID_KEY, VAPID_PRIVATE_KEY) : aucune alerte ne peut partir.</p>
      {:else if push.needsInstall}
        <p class="a-card warn small">Sur iPhone : ouvre zik-music.fr dans Safari, touche Partager puis « Sur l'écran d'accueil », et ouvre l'admin depuis cette icône pour activer les alertes.</p>
      {:else if !push.supported}
        <p class="a-muted small">Ce navigateur ne gère pas les notifications.</p>
      {:else}
        <div class="m-head">
          <div>
            <b>Cet appareil</b>
            <p class="a-muted small">{push.subscribed ? 'Reçoit les alertes' : 'Ne reçoit rien'}</p>
          </div>
          <button class="a-btn {push.subscribed ? '' : 'primary'}" type="button" disabled={push.busy} onclick={togglePush}>{push.subscribed ? 'Désactiver' : 'Activer les alertes'}</button>
        </div>
      {/if}
      {#if pushError}<p class="a-err">{pushError}</p>{/if}

      <form method="POST" action="?/alerts" class="grid" use:enhance={submit('alerts')}>
        {#each data.alerts.kinds as k (k.key)}
          <label class="a-check"><input type="checkbox" name={k.key} checked={k.on} /> {k.label}</label>
        {/each}
        <div class="a-btns">
          <button class="a-btn primary" type="submit" disabled={busy === 'alerts'}>{busy === 'alerts' ? 'Enregistrement…' : 'Enregistrer'}</button>
          <button class="a-btn" formaction="?/alertTest" disabled={busy === 'alerts'}>Envoyer un test</button>
        </div>
      </form>
      {#if form?.alertsSaved}<p class="a-ok">Enregistré.</p>{/if}
      {#if form?.alertTestSent !== undefined}<p class="a-ok">Test envoyé à {form.alertTestSent} appareil{form.alertTestSent > 1 ? 's' : ''}.</p>{/if}
      {#if form?.alertsError}<p class="a-err">{form.alertsError}</p>{/if}

      {#if data.alerts.devices.length}
        <ul class="a-list">
          {#each data.alerts.devices as d, i (i)}
            <li class="a-row">
              <span class="a-row-main">
                <span class="a-row-title">{describeDevice(d.user_agent) ?? 'Appareil inconnu'}</span>
                <span class="a-row-sub">Ajouté {ago(d.created_at)}{d.last_success_at ? ` · dernière alerte reçue ${ago(d.last_success_at)}` : ''}</span>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <h2 class="a-h2">Prévenir tout le monde</h2>
    <form method="POST" action="?/broadcast" class="a-card grid" use:enhance={submit('broadcast')}>
      <p class="a-muted small">Une notification dans la cloche de chaque joueur inscrit. Elle disparaît au bout de 24 h. Les nouveautés de /nouveautes sont déjà annoncées toutes seules à chaque mise en ligne.</p>
      <label class="a-label">Titre<input class="a-input" name="title" maxlength="80" required bind:value={title} placeholder="Ex. Soirée blind test ce vendredi" /></label>
      <label class="a-label">Message (optionnel)<textarea class="a-textarea" name="body" rows="2" maxlength="240" bind:value={body}></textarea></label>
      <label class="a-label">Lien (optionnel)<input class="a-input" name="url" bind:value={url} placeholder="/salon" /></label>
      {#if title.trim()}
        <div class="preview" aria-label="Aperçu">
          <span class="z">Z</span>
          <p><b>{title}</b>{#if body.trim()}<br>{body}{/if}</p>
        </div>
      {/if}
      {#if confirmSend}
        <div class="a-btns">
          <button class="a-btn primary" type="submit" disabled={busy === 'broadcast'}>{busy === 'broadcast' ? 'Envoi…' : 'Oui, envoyer à tout le monde'}</button>
          <button class="a-btn" type="button" onclick={() => (confirmSend = false)}>Annuler</button>
        </div>
      {:else}
        <button class="a-btn primary" type="button" disabled={!title.trim()} onclick={() => (confirmSend = true)}>Envoyer…</button>
      {/if}
      {#if form?.broadcastSent !== undefined}<p class="a-ok">Envoyée à {form.broadcastSent} joueurs.</p>{/if}
      {#if form?.broadcastError}<p class="a-err">{form.broadcastError}</p>{/if}
    </form>

    <h2 class="a-h2">Vidéos des salons</h2>
    <form method="POST" action="?/video" class="a-card grid" use:enhance={submit('video')}>
      <p class="a-muted small">Quand un titre n'a pas de vidéo épinglée, le salon cherche sur YouTube. Ces réglages évitent les mauvaises versions.</p>
      <label class="a-label">
        Mots à éviter dans le titre de la vidéo (séparés par des virgules)
        <input class="a-input" name="exclude" value={data.video.exclude.join(', ')} />
      </label>
      <label class="a-label">
        Ne jamais démarrer avant (secondes)
        <input class="a-input narrow" type="number" name="minStart" min="0" max="90" value={data.video.minStart} />
      </label>
      <button class="a-btn primary" type="submit" disabled={busy === 'video'}>{busy === 'video' ? 'Enregistrement…' : 'Enregistrer'}</button>
      {#if form?.videoSaved}<p class="a-ok">Enregistré : appliqué dès la prochaine manche.</p>{/if}
      {#if form?.videoError}<p class="a-err">{form.videoError}</p>{/if}
    </form>

    <h2 class="a-h2">Sources du son</h2>
    <form method="POST" action="?/sources" class="a-card grid" use:enhance={submit('sources')}>
      <p class="a-muted small">Soirées seulement. À ne couper qu'en cas de problème avec une source. Sans YouTube, la TV joue l'extrait Deezer. Sans Deezer, elle ne joue que les vidéos. Les deux coupées, les soirées n'ont plus de son. Les parties en cours changent au titre suivant.</p>
      {#if !data.sources.youtube || !data.sources.deezer}<p class="a-err">{data.sources.youtube || data.sources.deezer ? 'Une source du son est coupée.' : "Les deux sources sont coupées : les soirées n'ont plus de son."}</p>{/if}
      <label class="a-check"><input type="checkbox" name="youtube" checked={data.sources.youtube} /> Vidéos YouTube (TV des soirées)</label>
      <label class="a-check"><input type="checkbox" name="deezer" checked={data.sources.deezer} /> Extraits Deezer (TV des soirées)</label>
      <button class="a-btn primary" type="submit" disabled={busy === 'sources'}>{busy === 'sources' ? 'Enregistrement…' : 'Enregistrer'}</button>
      {#if form?.sourcesSaved}<p class="a-ok">Enregistré.</p>{/if}
      {#if form?.sourcesError}<p class="a-err">{form.sourcesError}</p>{/if}
    </form>
    <form method="POST" action="?/deezerIds" class="a-card grid" use:enhance={submit('deezerIds')}>
      <p class="a-muted small">Cherche l'identifiant Deezer des titres qui n'en ont pas, 200 par clic (environ une minute). Un titre dont l'artiste ou le titre ne correspond pas exactement reste sans identifiant.</p>
      <p>{data.deezerLeft === null ? 'Titres à vérifier : inconnu.' : `Titres à vérifier : ${data.deezerLeft}`}</p>
      <button class="a-btn" type="submit" disabled={busy === 'deezerIds' || data.deezerLeft === 0}>{busy === 'deezerIds' ? 'Recherche…' : 'Compléter les identifiants Deezer'}</button>
      {#if form?.deezerIds}<p class="a-ok">Vérifiés : {form.deezerIds.checked}, trouvés : {form.deezerIds.found}{form.deezerIds.failed ? `, ${form.deezerIds.failed} à reprendre` : ''}.</p>{/if}
      {#if form?.deezerIdsError}<p class="a-err">{form.deezerIdsError}</p>{/if}
    </form>
    <form method="POST" action="?/soundPrep" class="a-card grid" use:enhance={submit('soundPrep')}>
      <p class="a-muted small">Chaque nuit, entre 2 h et 7 h, le serveur prépare sur Deezer les extraits candidats des titres à réparer. Ce bouton en prépare 40 tout de suite, sauf pendant une manche.</p>
      <button class="a-btn" type="submit" disabled={busy === 'soundPrep'}>{busy === 'soundPrep' ? 'Préparation…' : 'Préparer des sons maintenant'}</button>
      {#if form?.soundPrep}<p class="a-ok">Préparés : {form.soundPrep.prepared}, avec candidats : {form.soundPrep.found}{form.soundPrep.stopped === 'playing' ? ', arrêté : une manche a commencé' : form.soundPrep.stopped === 'deezer' ? ', arrêté : Deezer ne répond pas' : ''}.</p>{/if}
      {#if form?.soundPrepError}<p class="a-err">{form.soundPrepError}</p>{/if}
    </form>

    <h2 class="a-h2">Maintenance</h2>
    <form method="POST" action="?/notice" class="a-card grid" use:enhance={submit('notice')}>
      <p class="a-muted small">Un bandeau tout de suite sur la TV, la régie et les téléphones de tous les salons, et sur /statut. Il reste jusqu'à ce que tu le retires, même après un redémarrage. La partie continue.</p>
      <label class="a-label">Annonce<input class="a-input" name="message" maxlength="200" bind:value={noticeText} onkeydown={noEnter} placeholder="Ex. Courte mise à jour à 23 h : la partie reprend toute seule." /></label>
      <div class="a-btns">
        {#if confirmNotice}
          <button class="a-btn primary" type="submit" disabled={busy === 'notice' || !noticeText.trim()}>{busy === 'notice' ? 'Publication…' : 'Oui, publier sur tous les salons'}</button>
          <button class="a-btn" type="button" onclick={() => (confirmNotice = false)}>Annuler</button>
        {:else}
          <button class="a-btn primary" type="button" disabled={!noticeText.trim()} onclick={() => (confirmNotice = true)}>Publier partout…</button>
          {#if data.notice}<button class="a-btn" type="submit" name="clear" value="1" disabled={busy === 'notice'}>Retirer l'annonce</button>{/if}
        {/if}
      </div>
      {#if form?.noticeSaved}<p class="a-ok">{data.notice ? 'Annonce en ligne.' : 'Aucune annonce en ligne.'}</p>{/if}
      {#if form?.noticeError}<p class="a-err">{form.noticeError}</p>{/if}
    </form>
    <form method="POST" action="?/maintenance" class="a-card grid maint" class:on={data.maintenance?.enabled} use:enhance={submit('maintenance')}>
      <div class="m-head">
        <div>
          <b>Mode maintenance</b>
          <p class="a-muted small">{data.maintenance?.enabled ? "Actif : le site est fermé sauf l'admin" : 'Le site est ouvert'}</p>
        </div>
        <label class="switch">
          <input type="checkbox" name="enabled" role="switch" bind:checked={maintEnabled} />
          <span aria-hidden="true"></span>
          <span class="a-sr">Activer le mode maintenance</span>
        </label>
      </div>
      {#if maintEnabled || data.maintenance?.enabled}
        <label class="a-label">Message affiché aux visiteurs<textarea class="a-textarea" name="message" rows="2" maxlength="500" bind:value={maintMessage}></textarea></label>
      {/if}
      {#if maintEnabled !== !!data.maintenance?.enabled || maintMessage !== (data.maintenance?.message ?? '')}
        <button class="a-btn primary" type="submit" disabled={busy === 'maintenance'}>{busy === 'maintenance' ? 'Enregistrement…' : 'Appliquer'}</button>
      {/if}
      {#if form?.maintenanceSaved}<p class="a-ok">Enregistré.</p>{/if}
      {#if form?.maintenanceError}<p class="a-err">{form.maintenanceError}</p>{/if}
    </form>
  </div>
</div>

<style>
  .grid { display: grid; gap: 12px; }
  .grid > .a-btn { justify-self: start; }
  .small { font-size: 0.82rem; }
  .narrow { max-width: 120px; }
  .preview { display: flex; gap: 10px; padding: 12px; border-radius: 10px; background: var(--a-bg); font-size: 0.85rem; }
  .z { flex: 0 0 32px; height: 32px; display: grid; place-items: center; border-radius: 50%; background: var(--a-accent); color: #1a0018; font-family: var(--a-display); font-weight: 900; }

  .maint.on { border-color: var(--a-bad); background: var(--a-bad-soft); }
  .m-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .switch { position: relative; flex: 0 0 auto; cursor: pointer; }
  .switch input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
  .switch span[aria-hidden] { display: block; position: relative; width: 46px; height: 26px; border: 1px solid var(--a-line); border-radius: 99px; background: var(--a-surface2); }
  .switch span[aria-hidden]::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--a-muted); transition: transform 0.2s; }
  .switch input:checked + span { background: var(--a-bad); border-color: var(--a-bad); }
  .switch input:checked + span::after { transform: translateX(20px); background: #2a0606; }
  .switch input:focus-visible + span { outline: 2px solid var(--a-accent); outline-offset: 2px; }
</style>
