<script>
  import { callState } from '#lib/shared/admin/dossier.js';
  import { clock } from '#lib/shared/admin/stats-utils.js';

  /** En-tête du dossier : le salon, quand il a appelé, ce qu'il a dit. */
  let { call, summary } = $props();

  const st = $derived(callState(call));
  const day = $derived(new Date(call.requestedAt).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }));
  const bilan = $derived(
    [
      call.closedAt ? `Soirée finie à ${clock(call.closedAt)}` : 'Salon encore ouvert ou fermeture non notée',
      `${summary.joueurs} joueur${summary.joueurs > 1 ? 's' : ''}`,
      `${summary.manches} manche${summary.manches > 1 ? 's' : ''} jouée${summary.manches > 1 ? 's' : ''}`,
    ].join(', '),
  );
</script>

<header class="a-card">
  <p class="tags"><span class="code">{call.code}</span>{#if call.pro}<em class="a-tag accent">Pro</em>{/if}<em class="a-tag {st.tone}">{st.label}</em></p>
  <h2>Appel du {day} à {clock(call.requestedAt)}{summary.manche ? `, manche ${summary.manche}` : ''}</h2>
  <p class="a-muted">{call.message ? `« ${call.message} » ` : ''}{bilan}.</p>
</header>

<style>
  .tags { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 0; }
  .code { font-family: ui-monospace, monospace; font-size: 1.2rem; letter-spacing: 0.12em; color: var(--a-fg); }
  h2 { margin: 10px 0 6px; font-family: var(--a-display); font-size: 1.6rem; font-weight: 800; text-transform: uppercase; color: var(--a-fg); line-height: 1.05; }
  p:last-child { margin: 0; overflow-wrap: anywhere; }
</style>
