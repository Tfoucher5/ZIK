<script>
  import { goto } from '$app/navigation';

  /** Champ et résultats de Chercher, dans la fenêtre Ctrl+K ou la page Chercher. */
  let { palette, onClose = null, autofocus = false } = $props();
  const uid = $props.id();

  function open(item) {
    const href = palette.pick(item);
    if (!href) return;
    onClose?.();
    palette.reset();
    goto(href);
  }

  function keys(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palette.move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palette.move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); open(); }
  }

  // L'option choisie aux flèches reste visible dans la liste
  $effect(() => {
    if (palette.items.length) document.getElementById(`${uid}-${palette.active}`)?.scrollIntoView?.({ block: 'nearest' });
  });

  const focus = (el) => { if (autofocus) el.focus(); };
</script>

<div class="sp">
  <label class="a-search field">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
    <span class="a-sr">Chercher un titre, une playlist, un joueur, une page ou un code de soirée</span>
    <input
      type="search"
      placeholder="Titre, playlist, joueur, page, code de soirée…"
      autocomplete="off"
      spellcheck="false"
      role="combobox"
      aria-expanded={palette.items.length > 0}
      aria-autocomplete="list"
      aria-controls="{uid}-list"
      aria-activedescendant={palette.items.length ? `${uid}-${palette.active}` : undefined}
      value={palette.query}
      oninput={(e) => palette.type(e.currentTarget.value)}
      onkeydown={keys}
      {@attach focus}
    />
    {#if onClose}<button type="button" class="esc" onclick={onClose}>Échap</button>{/if}
  </label>

  <div class="list" id="{uid}-list" role="listbox" aria-label="Résultats">
    {#each palette.groups as g (g.title)}
      <div class="grpbox" role="group" aria-label={g.title}>
      <p class="grp" aria-hidden="true">{g.title}</p>
      {#each g.items as it (it.href)}
        {@const i = palette.items.indexOf(it)}
        <button type="button" role="option" tabindex="-1" id="{uid}-{i}" class="it" class:on={i === palette.active} aria-selected={i === palette.active} onclick={() => open(it)} onmousemove={() => (palette.active = i)}>
          <span class="lbl">{it.label}</span>
          {#if it.sub}<span class="sub">{it.sub}</span>{/if}
        </button>
      {/each}
      </div>
    {/each}
  </div>
  {#if palette.failed}
    <p class="msg" role="status">Recherche impossible pour l'instant. <button type="button" class="again" onclick={() => palette.retry()}>Réessayer</button></p>
  {:else if palette.query.trim() && !palette.items.length}
    <p class="msg" role="status">{palette.loading ? 'Recherche…' : `Rien pour « ${palette.query.trim()} ».`}</p>
  {/if}

  <p class="hint">Fautes, accents et ordre des mots tolérés. Un code de 6 caractères ouvre la soirée.</p>
  <p class="keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> choisir <kbd>↵</kbd> ouvrir {#if onClose}<kbd>Échap</kbd> fermer{/if}</p>
</div>

<style>
  .sp { display: grid; gap: 8px; min-width: 0; }
  .field { min-height: 52px; border-radius: 14px; padding: 0 14px; }
  .field svg { flex-basis: 20px; width: 20px; height: 20px; stroke: var(--a-muted); }
  .field input { min-height: 50px; font-size: 1.05rem; }
  input::-webkit-search-cancel-button { display: none; }
  .esc {
    min-height: 44px;
    border: 0;
    background: none;
    color: var(--a-muted);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .list, .grpbox { display: grid; gap: 2px; }
  .list { max-height: min(60vh, 520px); overflow-y: auto; }
  .grp {
    margin-top: 10px;
    padding: 0 12px 2px;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--a-dim);
  }
  .it {
    display: grid;
    gap: 2px;
    min-height: 48px;
    padding: 8px 12px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .it.on { background: var(--a-surface2); box-shadow: inset 3px 0 0 var(--a-accent); }
  .lbl { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { font-size: 0.82rem; color: var(--a-muted); }
  .msg { padding: 8px 12px; color: var(--a-muted); }
  .again { min-height: 44px; padding: 0 10px; border: 0; background: none; color: var(--a-fg); font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
  .hint { padding: 0 4px; font-size: 0.8rem; color: var(--a-dim); }
  .keys { display: none; padding: 0 4px; font-size: 0.8rem; color: var(--a-dim); }
  kbd {
    margin-right: 2px;
    padding: 1px 6px;
    border: 1px solid var(--a-line);
    border-radius: 5px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.72rem;
  }
  @media (min-width: 900px) { .keys { display: block; } }
</style>
