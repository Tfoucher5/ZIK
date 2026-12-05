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
    else if (e.key === 'Escape' && onClose) { e.preventDefault(); onClose(); }
  }

  const focus = (el) => { if (autofocus) el.focus(); };
</script>

<div class="sp">
  <label class="field">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
    <span class="a-sr">Chercher un titre, une playlist, un joueur, une page ou un code de soirée</span>
    <input
      type="search"
      placeholder="Titre, playlist, joueur, page, code de soirée…"
      autocomplete="off"
      spellcheck="false"
      role="combobox"
      aria-expanded={palette.items.length > 0}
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
      <p class="grp" role="presentation">{g.title}</p>
      {#each g.items as it (it.href)}
        {@const i = palette.items.indexOf(it)}
        <button type="button" role="option" id="{uid}-{i}" class="it" class:on={i === palette.active} aria-selected={i === palette.active} onclick={() => open(it)} onmousemove={() => (palette.active = i)}>
          <span class="lbl">{it.label}</span>
          {#if it.sub}<span class="sub">{it.sub}</span>{/if}
        </button>
      {/each}
    {/each}
    {#if palette.failed}
      <p class="msg" role="status">Recherche impossible pour l'instant. Réessaie.</p>
    {:else if palette.query.trim() && !palette.items.length}
      <p class="msg" role="status">Rien pour « {palette.query.trim()} ».</p>
    {/if}
  </div>

  <p class="hint">Fautes, accents et ordre des mots tolérés. Un code de 6 caractères ouvre la soirée.</p>
  <p class="keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> choisir <kbd>↵</kbd> ouvrir {#if onClose}<kbd>Échap</kbd> fermer{/if}</p>
</div>

<style>
  .sp { display: grid; gap: 8px; min-width: 0; }
  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 14px;
    border: 1px solid var(--a-line);
    border-radius: 14px;
    background: var(--a-surface);
  }
  .field:focus-within { border-color: var(--a-muted); }
  svg { width: 20px; height: 20px; flex: none; fill: none; stroke: var(--a-muted); stroke-width: 2; stroke-linecap: round; }
  input {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    border: 0;
    background: transparent;
    color: var(--a-fg);
    font: inherit;
    font-size: 1.05rem;
    outline: none;
  }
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
  .list { display: grid; gap: 2px; max-height: min(60vh, 520px); overflow-y: auto; }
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
  .msg { padding: 12px; color: var(--a-muted); }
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
