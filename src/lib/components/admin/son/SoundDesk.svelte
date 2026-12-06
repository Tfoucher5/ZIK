<script>
  import { onMount } from 'svelte';
  import { Desk } from './desk.svelte.js';
  import CandidateRow from './CandidateRow.svelte';
  import DeskQueue from './DeskQueue.svelte';
  import DeskKeys from './DeskKeys.svelte';
  import { deskKey } from './deskKeys.js';
  import { invalidateAll } from '$app/navigation';
  import { currentSound, issueText, DESK_PAGE } from '#lib/shared/admin/soundDesk.js';

  /** Poste « Choisir le son » sur une file : un titre à la fois, au clavier. */
  let { tracks, done = $bindable(0) } = $props();
  // svelte-ignore state_referenced_locally
  const desk = new Desk(tracks);
  const t = $derived(desk.current);
  const pct = $derived(desk.total ? Math.round((100 * desk.done) / desk.total) : 0);

  $effect(() => {
    done = desk.done;
  });

  function onkey(e) {
    if (deskKey(e, desk)) e.preventDefault();
  }

  onMount(() => {
    desk.prefetch();
    return () => desk.stop();
  });
</script>

<svelte:window onkeydown={onkey} />

<div class="desk">
  <div class="mprog" class:none={!desk.total} aria-hidden="true">
    <span class="bar"><i style:width="{pct}%"></i></span>
    <span>{Math.min(desk.done + 1, desk.total)} / {desk.total}</span>
  </div>

  <div class="cols">
    <div class="left">
      <div class="queue"><DeskQueue queue={desk.queue} done={desk.done} total={desk.total} /></div>
      {#if desk.session.length}
        <section class="a-card session">
          <h3 class="a-label-dot">Cette session</h3>
          {#each desk.session as entry (entry)}
            <div class="done">
              <span><b>{entry.track.title}</b> · {entry.track.artist}<br /><small class="a-muted">{entry.text}</small></span>
              <button class="a-btn" type="button" disabled={desk.busy} onclick={() => desk.undo(entry)}>Annuler</button>
            </div>
          {/each}
        </section>
      {/if}
    </div>

    <div class="work">
      {#if !t}
        <div class="empty">
          {#if desk.total >= DESK_PAGE}
            <p class="big">{desk.done} titres traités.</p>
            <p class="a-muted">Charger la suite vide « Cette session » : ces choix ne s'annuleront plus d'ici.</p>
            <button class="a-btn primary" type="button" onclick={() => invalidateAll()}>Charger la suite</button>
          {:else}
            <p class="big">Tout est fait dans cette file.</p>
            <a class="a-btn" href="/admin/tracks?f=nosound">Voir les titres sans son</a>
          {/if}
        </div>
      {:else}
        <header class="head">
          {#if t.cover_url}<img src={t.cover_url} alt="" width="120" height="120" />{:else}<span class="cover">{t.title.slice(0, 1)}</span>{/if}
          <div class="who">
            <p class="lbl">Titre {desk.done + 1} / {desk.total}{t.issues?.length ? ' · signalé' : ''}</p>
            <h2>{t.title}</h2>
            <p class="art">{t.artist} · son actuel : {currentSound(t)}</p>
          </div>
        </header>
        {#if issueText(t.issues)}<p class="note">{issueText(t.issues)}</p>{/if}

        {#if desk.error}<p class="a-err" role="alert">{desk.error}</p>{/if}
        {#if desk.audioErr}<p class="a-err" role="alert">{desk.audioErr} <button class="a-btn" type="button" onclick={() => desk.move(1)}>Candidat suivant</button></p>{/if}

        {#if desk.candidates.length}
          <div class="list">
            {#each desk.candidates as cand, i (cand.deezer_id)}
              <CandidateRow {cand} n={i + 1} selected={i === desk.selected} playing={desk.playing && i === desk.selected} onselect={() => desk.select(i)} ontoggle={() => desk.toggle()} />
            {/each}
          </div>
          <p class="from">L'extrait part toujours de 0:00.</p>
        {:else}
          <div class="empty">
            <p>Rien trouvé sur Deezer pour « {t.title} » de {t.artist}.</p>
            <p class="a-muted">Ignore-le pour l'instant : il sera cherché à nouveau à la prochaine préparation, dans 30 jours au plus.</p>
          </div>
        {/if}

        <div class="actions">
          <button class="a-btn go" class:primary={desk.candidate} type="button" disabled={desk.busy || !desk.candidate} onclick={() => desk.choose()}>{desk.busy ? 'Enregistrement…' : 'Valider · suivant'}</button>
          <button class="a-btn" type="button" disabled={desk.busy} onclick={() => desk.skip()}>Passer</button>
          <button class="a-btn ghost" type="button" disabled={desk.busy} onclick={() => desk.ignore()}>Ignorer</button>
          <DeskKeys />
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .desk { display: grid; gap: 16px; padding-bottom: 96px; }
  .mprog { display: flex; align-items: center; gap: 14px; font-family: var(--a-mono); font-size: 0.8rem; letter-spacing: 0.14em; color: var(--a-muted); }
  .mprog.none { display: none; }
  .mprog .bar { flex: 1; height: 5px; overflow: hidden; border-radius: 3px; background: var(--a-line); }
  .mprog i { display: block; height: 100%; background: var(--a-grad); }
  .cols { display: grid; gap: 16px; }
  /* Téléphone : le bac est caché, « Cette session » passe sous le poste */
  .left { display: contents; }
  .queue { display: none; }
  .session { order: 2; }
  .work, .list, .left { align-content: start; gap: 12px; }
  .work, .list { display: grid; }
  .head { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; align-items: center; }
  .head img, .cover { width: 92px; height: 92px; border-radius: 16px; object-fit: cover; }
  .cover { display: grid; place-items: center; background: var(--a-grad); font-family: var(--a-display); font-size: 2.6rem; font-weight: 900; }
  .lbl { font-family: var(--a-mono); font-size: 0.72rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--a-muted); }
  .who h2 {
    font-family: var(--a-display);
    font-size: clamp(2.4rem, 10vw, 4.4rem);
    font-weight: 900;
    line-height: 0.9;
    text-transform: uppercase;
    overflow-wrap: anywhere;
  }
  .art { margin-top: 4px; color: var(--a-muted); }
  .note { padding: 10px 14px; border-radius: 12px; background: var(--a-warn-soft); color: var(--a-warn); overflow-wrap: anywhere; }
  .from { font-size: 0.82rem; color: var(--a-dim); }
  .empty { display: grid; gap: 10px; justify-items: start; padding: 20px 0; }
  .big { font-family: var(--a-display); font-size: 2rem; font-weight: 900; text-transform: uppercase; }
  .session { display: grid; gap: 4px; }
  .done { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; font-size: 0.9rem; }
  .actions {
    position: fixed;
    inset: auto 0 calc(var(--a-tabs-h, 0px) + env(safe-area-inset-bottom, 0px)) 0;
    z-index: 5;
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr);
    gap: 6px;
    padding: 10px 12px;
    border-top: 1px solid var(--a-line);
    background: color-mix(in srgb, var(--a-bg) 92%, transparent);
    backdrop-filter: blur(10px);
  }
  .actions .a-btn { min-height: 56px; padding-inline: 14px; }
  .actions .go { order: 3; min-width: 0; padding-inline: 12px; font-size: 1.05rem; letter-spacing: 0.02em; }
  .actions .ghost { padding-inline: 8px; border-color: transparent; background: none; font-size: 0.9rem; }
  @media (min-width: 900px) {
    .desk { padding-bottom: 0; }
    .mprog { display: none; }
    .cols { grid-template-columns: 320px minmax(0, 1fr); gap: 20px; }
    .left { display: grid; }
    .queue { display: block; }
    .session { order: 0; }
    .work {
      padding: 24px;
      border: 1px solid transparent;
      border-radius: 24px;
      background:
        linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
        var(--a-edge) border-box;
    }
    .head img, .cover { width: 120px; height: 120px; }
    .actions { position: static; display: flex; flex-wrap: wrap; align-items: center; padding: 8px 0 0; border: 0; background: none; backdrop-filter: none; }
    .actions .go { order: 0; }
    .actions .a-btn { min-height: 52px; padding-inline: 22px; }
  }
</style>
