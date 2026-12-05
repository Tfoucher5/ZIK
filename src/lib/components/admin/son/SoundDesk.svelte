<script>
  import { onMount } from 'svelte';
  import { Desk } from './desk.svelte.js';
  import CandidateRow from './CandidateRow.svelte';
  import DeskKeys from './DeskKeys.svelte';
  import { currentSound, issueText } from '#lib/shared/admin/soundDesk.js';

  /** Poste « Choisir le son » sur une file : un titre à la fois, au clavier. */
  let { tracks } = $props();
  // svelte-ignore state_referenced_locally
  const desk = new Desk(tracks);
  const t = $derived(desk.current);
  const pct = $derived(desk.total ? Math.round((100 * desk.done) / desk.total) : 0);

  const typing = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"]');

  function onkey(e) {
    if (typing(e.target) || e.altKey || e.metaKey) return;
    if (e.ctrlKey) {
      if (e.key.toLowerCase() === 'z') { e.preventDefault(); desk.undo(); }
      return;
    }
    const k = e.key.toLowerCase();
    if (/^[1-6]$/.test(k)) desk.select(Number(k) - 1);
    else if (k === ' ') desk.toggle();
    else if (k === 'enter' && e.target?.tagName !== 'BUTTON') desk.choose();
    else if (k === 's') desk.skip();
    else if (k === 'i') desk.ignore();
    else if (k === 'arrowdown') desk.move(1);
    else if (k === 'arrowup') desk.move(-1);
    else return;
    e.preventDefault();
  }

  onMount(() => {
    desk.prefetch();
    return () => desk.stop();
  });
</script>

<svelte:window onkeydown={onkey} />

<div class="desk">
  <div class="prog" aria-live="polite">
    <span><b>{desk.done}</b> sur <b>{desk.total}</b> traités</span>
    <span class="bar"><span style="width:{pct}%"></span></span>
  </div>

  <div class="cols">
    <div class="work">
      {#if !t}
        <div class="a-card empty">
          <p class="big">Tout est fait dans cette file.</p>
          <a class="a-btn" href="/admin/tracks?f=nosound">Voir les titres sans son</a>
        </div>
      {:else}
        <header class="a-card head">
          {#if t.cover_url}<img src={t.cover_url} alt="" width="64" height="64" />{:else}<span class="cover">{t.title.slice(0, 1)}</span>{/if}
          <div class="who">
            <h2>{t.title}</h2>
            <p class="a-muted">{t.artist}</p>
          </div>
          <p class="state">
            {#if issueText(t.issues)}<b class="warn">{issueText(t.issues)}</b>{/if}
            Son actuel : {currentSound(t)}.
          </p>
        </header>

        {#if desk.error}<p class="a-err" role="alert">{desk.error}</p>{/if}
        {#if desk.audioErr}<p class="a-err" role="alert">{desk.audioErr} <button class="a-btn small" type="button" onclick={() => desk.move(1)}>Candidat suivant</button></p>{/if}

        {#if desk.candidates.length}
          <div class="list">
            {#each desk.candidates as cand, i (cand.deezer_id)}
              <CandidateRow {cand} n={i + 1} selected={i === desk.selected} playing={desk.playing && i === desk.selected} onselect={() => desk.select(i)} ontoggle={() => desk.toggle()} />
            {/each}
          </div>
        {:else}
          <div class="a-card empty">
            <p>Rien trouvé sur Deezer pour « {t.title} » de {t.artist}.</p>
            <p class="a-muted small">Ignore-le pour l'instant : il sera cherché à nouveau dans 30 jours.</p>
          </div>
        {/if}
      {/if}
    </div>

    <aside class="side">
      <DeskKeys />
      {#if desk.session.length}
        <section class="a-card">
          <h3 class="a-h2">Cette session</h3>
          {#each desk.session as entry (entry)}
            <div class="done">
              <span><b>{entry.track.title}</b> · {entry.track.artist}<br /><small class="a-muted">{entry.text}</small></span>
              <button class="a-btn" type="button" disabled={desk.busy} onclick={() => desk.undo(entry)}>Annuler</button>
            </div>
          {/each}
        </section>
      {/if}
    </aside>
  </div>

  {#if t}
    <div class="actions">
      <button class="a-btn" type="button" onclick={() => desk.skip()}>Passer</button>
      <button class="a-btn" type="button" disabled={desk.busy} onclick={() => desk.ignore()}>Ignorer</button>
      <button class="a-btn primary" type="button" disabled={desk.busy || !desk.candidate} onclick={() => desk.choose()}>{desk.busy ? 'Enregistrement…' : 'Valider et suivant'}</button>
    </div>
  {/if}
</div>

<style>
  .desk { display: grid; gap: 16px; padding-bottom: 88px; }
  .prog { display: grid; gap: 6px; }
  .bar { display: block; height: 4px; border-radius: 2px; background: var(--a-line); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--a-accent); }
  .cols { display: grid; gap: 16px; }
  .work, .list, .side { display: grid; gap: 12px; align-content: start; }
  .head { display: grid; grid-template-columns: auto 1fr; gap: 14px; align-items: center; }
  .head img, .cover { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; }
  .cover { display: grid; place-items: center; background: var(--a-surface2); font-size: 1.6em; font-weight: 700; }
  .who h2 { margin: 0; font-family: var(--a-display); text-transform: uppercase; overflow-wrap: anywhere; }
  .who p { margin: 2px 0 0; }
  .state { grid-column: 1 / -1; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--a-warn-soft); }
  .warn { color: var(--a-warn); }
  .empty { display: grid; gap: 10px; justify-items: start; }
  .big { font-size: 1.2em; font-weight: 600; margin: 0; }
  .done { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; }
  .done .a-btn, .actions .a-btn { min-height: 44px; }
  .actions {
    position: fixed;
    inset: auto 0 calc(var(--a-tabs-h, 0px) + env(safe-area-inset-bottom, 0px)) 0;
    z-index: 5;
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 8px;
    padding: 10px 14px;
    border-top: 1px solid var(--a-line);
    background: var(--a-surface);
  }
  @media (min-width: 900px) {
    .desk { padding-bottom: 0; }
    .actions { position: static; display: flex; justify-content: flex-end; padding: 0; border: 0; background: none; }
  }
  @media (min-width: 1024px) {
    .cols { grid-template-columns: minmax(0, 1fr) 320px; }
    .head { grid-template-columns: auto 1fr minmax(0, 1.2fr); }
    .state { grid-column: auto; }
  }
</style>
