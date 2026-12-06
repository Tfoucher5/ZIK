<script>
  import { span } from '#lib/shared/admin/heart.js';

  /** Écrans par rôle, et qui a décroché depuis combien de temps. */
  let { h, now } = $props();

  const on = $derived(h.players - h.offline.length);
  const off = $derived(h.offline.length);
  const rows = $derived([
    h.screens
      ? { k: 'TV', sub: `connectée${h.screens > 1 ? ` · ${h.screens} écrans` : ''}`, tag: 'OK', tone: 'good' }
      : { k: 'TV', sub: 'aucune TV connectée', tag: 'absente', tone: 'bad' },
    h.controls
      ? { k: 'Régie', sub: 'connectée', tag: 'OK', tone: 'good' }
      : { k: 'Régie', sub: 'pas de régie ouverte', tag: '—', tone: '' },
    {
      k: 'Téléphones',
      sub: `${on} connecté${on > 1 ? 's' : ''}${off ? ` · ${off} ${off > 1 ? 'ont' : 'a'} décroché` : ''}`,
      tag: off ? String(off) : 'OK',
      tone: off ? 'warn' : 'good',
    },
  ]);
</script>

<section class="a-card">
  <h3 class="a-h2">Écrans</h3>
  <ul>
    {#each rows as r (r.k)}
      <li>
        <span><b>{r.k}</b><span class="a-muted">{r.sub}</span></span>
        <em class="a-tag {r.tone}">{r.tag}</em>
      </li>
    {/each}
  </ul>
  {#if h.offline.length}
    <ul class="off">
      {#each h.offline as p (p.pseudo)}
        <li><span>{p.pseudo}</span><span class="warn">a décroché{p.since ? ` · ${span(now - p.since)}` : ''}</span></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
  li { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  li + li { border-top: 1px solid var(--a-line); padding-top: 8px; }
  li > span:first-child { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
  b { color: var(--a-fg); text-transform: uppercase; font-size: 0.9rem; }
  .off { margin-top: 10px; padding-left: 12px; font-size: 0.88rem; }
  .off li { border: 0; padding: 0; justify-content: flex-start; }
  .warn { color: var(--a-warn); font-family: ui-monospace, monospace; font-size: 0.82rem; }
</style>
