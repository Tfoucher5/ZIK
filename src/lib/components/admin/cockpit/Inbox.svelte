<script>
  /** « À toi de jouer » : ce qui attend une action, le plus urgent d'abord. */
  let { todo } = $props();

  const ICON = {
    calls: 'sos',
    missed_calls: 'sos',
    maintenance: 'sos',
    past_due: 'star',
    replies: 'mail',
    issues: 'note',
    reports: 'mail',
    errors: 'pulse',
    screens: 'pulse',
    limit: 'users',
  };
  const urgent = $derived(todo.filter((t) => t.tone !== 'info').length);
</script>

<section class="inbox" aria-labelledby="inbox-h">
  <div class="hd">
    <h2 id="inbox-h">À toi de jouer</h2>
    {#if urgent}<span class="a-tag bad">{urgent} en attente</span>{:else}<span class="a-tag good">Rien d'urgent</span>{/if}
  </div>
  {#if todo.length}
    <ul>
      {#each todo as t, i (t.key)}
        <li>
          <a class="row" href={t.href}>
            <span class="ico {t.tone}" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                {#if ICON[t.key] === 'sos'}<path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.01" />
                {:else if ICON[t.key] === 'star'}<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
                {:else if ICON[t.key] === 'mail'}<rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />
                {:else if ICON[t.key] === 'note'}<path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
                {:else if ICON[t.key] === 'users'}<circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
                {:else}<path d="M2 12h4l3-7 4 14 3-7h6" />{/if}
              </svg>
            </span>
            <span class="tx">{t.label}</span>
            <span class="a-btn small" class:primary={i === 0 && t.tone === 'bad'}>{t.action}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="calm">Rien ne t'attend. Profites-en pour <a href="/admin/reparer/son">préparer le son des titres</a>.</p>
  {/if}
</section>

<style>
  .inbox {
    min-width: 0;
    border: 1px solid transparent;
    border-radius: 22px;
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      var(--a-edge) border-box;
    overflow: hidden;
  }
  .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 18px 18px 12px; }
  h2 {
    font-family: var(--a-display);
    font-size: 1.6rem;
    font-weight: 900;
    line-height: 1;
    text-transform: uppercase;
    color: var(--a-fg);
  }
  ul { list-style: none; }
  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 68px;
    padding: 12px 18px;
    border-top: 1px solid var(--a-line);
    color: var(--a-fg);
  }
  .row:hover { background: rgba(255, 255, 255, 0.03); }
  .ico {
    flex: none;
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border: 1px solid var(--a-line);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    color: var(--a-cyan);
  }
  .ico.bad { color: var(--a-bad); background: var(--a-bad-soft); border-color: rgba(248, 113, 113, 0.28); }
  .ico.warn { color: var(--a-warn); background: var(--a-warn-soft); border-color: rgba(255, 179, 71, 0.28); }
  svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .tx { flex: 1; min-width: 0; font-weight: 600; line-height: 1.3; }
  .calm { padding: 8px 18px 22px; color: var(--a-muted); }
  .calm a { color: var(--a-fg); text-decoration: underline; text-underline-offset: 3px; }
  @media (max-width: 520px) {
    .row .a-btn { display: none; }
  }
</style>
