<script>
  /** Verdict du site en un coup d'œil, en tête de la barre latérale. */
  let { alerts, failed = false, compact = false } = $props();

  const live = $derived(alerts?.live);
  const state = $derived(
    failed
      ? { tone: 'warn', title: 'État injoignable' }
      : !alerts
        ? { tone: 'idle', title: 'Chargement…' }
      : live.calls > 0
        ? { tone: 'bad', title: live.calls > 1 ? `${live.calls} soirées appellent` : 'Une soirée appelle' }
        : alerts.todo > 0
          ? { tone: 'warn', title: `${alerts.todo} chose${alerts.todo > 1 ? 's' : ''} à voir` }
          : { tone: 'good', title: 'Tout roule' },
  );
  const sub = $derived(
    failed
      ? 'Nouvel essai dans 1 min'
      : !live
      ? ''
      : live.players > 0
        ? `${live.salons} soirée${live.salons > 1 ? 's' : ''} · ${live.players} joueur${live.players > 1 ? 's' : ''}`
        : 'Personne ne joue',
  );
  const href = $derived(live?.players > 0 || live?.calls > 0 ? '/admin/salons' : '/admin');
</script>

<a class="st {state.tone}" class:compact {href}>
  <span class="eq" class:on={live?.players > 0} aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  <span class="tx">
    <b>{state.title}</b>
    {#if sub && !compact}<span>{sub}</span>{/if}
  </span>
</a>

<style>
  .st {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--a-line);
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.03);
    --c: var(--a-muted);
  }
  .st.good { --c: var(--a-good); background: var(--a-good-soft); border-color: rgba(61, 220, 132, 0.25); }
  .st.warn { --c: var(--a-warn); background: var(--a-warn-soft); border-color: rgba(255, 179, 71, 0.28); }
  .st.bad { --c: var(--a-bad); background: var(--a-bad-soft); border-color: rgba(248, 113, 113, 0.4); }
  .st.compact { gap: 8px; padding: 6px 12px; border-radius: 99px; }
  .st.compact b { font-size: 0.85rem; }
  .st.compact .eq { height: 14px; }
  .tx { display: grid; gap: 1px; min-width: 0; }
  b {
    font-family: var(--a-display);
    font-size: 1rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--a-fg);
  }
  .tx span { font-size: 0.8rem; color: var(--a-muted); }
  .eq { display: flex; align-items: flex-end; gap: 2px; height: 20px; flex: none; }
  .eq i { width: 3px; height: 30%; border-radius: 2px; background: var(--c); }
  .eq.on i { animation: eq 1s ease-in-out infinite alternate; }
  .eq.on i:nth-child(2) { animation-delay: -0.4s; }
  .eq.on i:nth-child(3) { animation-delay: -0.7s; }
  .eq.on i:nth-child(4) { animation-delay: -0.2s; }
  @keyframes eq { from { height: 20%; } to { height: 100%; } }
  @media (prefers-reduced-motion: reduce) { .eq.on i { animation: none; height: 70%; } }
</style>
