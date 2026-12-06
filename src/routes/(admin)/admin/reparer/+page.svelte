<script>
  import { getContext } from 'svelte';
  import PageHeader from '#lib/components/admin/PageHeader.svelte';
  import Sheet from '#lib/components/admin/Sheet.svelte';
  import VideoFixer from '#lib/components/admin/VideoFixer.svelte';
  import TrackAudioDebugger from '#lib/components/admin/audio/TrackAudioDebugger.svelte';
  import IssueRow from '#lib/components/admin/reparer/IssueRow.svelte';
  import { ago } from '#lib/shared/admin/stats-utils.js';
  import { issueTally, hiddenText, issuesHeader, issueWhere, ISSUE_KINDS as KINDS, ISSUE_SOURCES as SOURCES } from '#lib/shared/admin/issueTally.js';

  const adminCtx = getContext('adminToken');
  const alertsCtx = getContext('adminAlerts');
  const token = $derived(adminCtx?.token ?? '');

  let view = $state('open');
  let kind = $state('all');
  let issues = $state(null);
  let totals = $state(null);
  let loadedView = $state(null);
  let seq = 0;
  let err = $state('');
  let current = $state(null);
  let sheetOpen = $state(false);
  let busy = $state(false);
  let actionErr = $state('');

  let artist = $state('');
  let title = $state('');
  let metaMsg = $state('');

  const tally = $derived(issueTally(issues, totals, kind));
  const counts = $derived(tally.counts);
  const shown = $derived((issues ?? []).filter((i) => kind === 'all' || i.kind === kind));
  const head = $derived(issuesHeader({ view, loaded: !!issues && loadedView === view, err, totals }));

  // Une réponse d'une vue quittée entre-temps est ignorée
  async function load() {
    if (!token) return;
    const turn = ++seq;
    const want = view;
    err = '';
    let r, d;
    try {
      r = await fetch(`/api/admin/issues?status=${want}&token=${encodeURIComponent(token)}`);
      d = await r.json();
    } catch {
      r = { ok: false };
      d = {};
    }
    if (turn !== seq) return;
    loadedView = want;
    if (!r.ok) { err = d.error || 'Chargement impossible.'; issues = []; totals = null; return; }
    issues = d.issues;
    totals = d.counts ?? null;
  }

  $effect(() => {
    view;
    issues = null;
    totals = null;
    load();
  });

  function open(issue) {
    current = issue;
    artist = issue.track.artist;
    title = issue.track.title;
    metaMsg = '';
    actionErr = '';
    sheetOpen = true;
  }

  async function act(action) {
    busy = true; actionErr = '';
    const r = await fetch(`/api/admin/issues?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: current.id, action }),
    });
    busy = false;
    if (!r.ok) { actionErr = (await r.json()).error; return; }
    sheetOpen = false;
    await load();
    alertsCtx?.refresh();
  }

  async function saveMeta(e) {
    e.preventDefault();
    busy = true; metaMsg = ''; actionErr = '';
    const r = await fetch(`/api/admin/track-audio-fix?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId: current.track.id, artist, title }),
    });
    busy = false;
    if (!r.ok) { actionErr = (await r.json()).error; return; }
    current.track.artist = artist.trim();
    current.track.title = title.trim();
    metaMsg = 'Titre corrigé.';
  }

</script>

<div class="adm-page">
  <PageHeader title={head.title}>
    <div class="a-seg" role="group" aria-label="État">
      <button type="button" aria-pressed={view === 'open'} onclick={() => (view = 'open')}>À faire</button>
      <button type="button" aria-pressed={view === 'done'} onclick={() => (view = 'done')}>Réglés</button>
    </div>
  </PageHeader>

  <div class="a-stack">
    <div class="a-seg kinds" role="group" aria-label="Type de problème">
      <button type="button" aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>Tout{#if issues}<b>{counts.all}</b>{/if}</button>
      {#each Object.entries(KINDS) as [k, v] (k)}
        <button type="button" aria-pressed={kind === k} title={v.hint} onclick={() => (kind = k)}>{v.label}{#if issues && counts[k]}<b>{counts[k]}</b>{/if}</button>
      {/each}
    </div>

    {#if head.chain}
      <a class="chain" href="/admin/reparer/videos">
        <span><b>{head.chain}</b> à réparer à la chaîne, une à la fois.</span>
        <span class="a-btn primary">Lancer</span>
      </a>
    {/if}

    {#if err}
      <p class="a-card bad">{err} <button class="a-btn" type="button" onclick={() => load()}>Réessayer</button></p>
    {:else if !issues}
      <p class="a-empty">Chargement…</p>
    {:else if !shown.length && tally.hidden}
      <p class="a-empty">{hiddenText(tally.hidden)}</p>
    {:else if !shown.length}
      <p class="a-empty">{view === 'open' ? 'Rien à réparer. Tout tourne.' : 'Aucun problème réglé récemment.'}</p>
    {:else}
      <ul class="list">
        {#each shown as i (i.id)}
          <li><IssueRow issue={i} done={view === 'done'} onopen={() => open(i)} /></li>
        {/each}
      </ul>
      {#if tally.hidden}<p class="a-empty">{hiddenText(tally.hidden)}</p>{/if}
    {/if}
  </div>
</div>

<Sheet bind:open={sheetOpen} title={current ? KINDS[current.kind].label : ''}>
  {#if current}
    {#key current.id}
      <div class="fix">
        <p class="who"><b>{current.track.artist}</b> · {current.track.title}</p>
        <p class="ctx">
          {SOURCES[current.source]}{issueWhere(current.context) ? ` · ${issueWhere(current.context)}` : ''}
          {current.count > 1 ? ` · signalé ${current.count} fois` : ''} · {ago(current.updated_at)}
        </p>
        {#if current.note}<p class="a-card note">« {current.note} »</p>{/if}

        {#if current.kind === 'video'}
          <VideoFixer track={current.track} reported={current.context.videoId ? current.context : null} {token} />
        {:else if current.kind === 'audio'}
          <TrackAudioDebugger trackId={current.track.id} {token} />
        {:else}
          {#if current.track.preview_url}
            <!-- svelte-ignore a11y_media_has_caption -->
            <audio controls preload="none" src={current.track.preview_url}></audio>
          {/if}
          <form class="meta" onsubmit={saveMeta}>
            <label class="a-label">Artiste<input class="a-input" bind:value={artist} required /></label>
            <label class="a-label">Titre<input class="a-input" bind:value={title} required /></label>
            <button class="a-btn primary" type="submit" disabled={busy || (artist === current.track.artist && title === current.track.title)}>Corriger le titre</button>
            {#if metaMsg}<p class="a-ok">{metaMsg}</p>{/if}
          </form>
          <details>
            <summary>L'extrait ne correspond pas au titre ?</summary>
            <TrackAudioDebugger trackId={current.track.id} {token} />
          </details>
        {/if}

        {#if actionErr}<p class="a-err">{actionErr}</p>{/if}
        <div class="a-btns end">
          {#if current.status === 'open'}
            <button class="a-btn good" type="button" disabled={busy} onclick={() => act('fix')}>✓ C'est réglé</button>
            <button class="a-btn" type="button" disabled={busy} onclick={() => act('ignore')}>Ignorer</button>
          {:else}
            <button class="a-btn" type="button" disabled={busy} onclick={() => act('reopen')}>Rouvrir</button>
          {/if}
        </div>
      </div>
    {/key}
  {/if}
</Sheet>

<style>
  .a-seg b { font-variant-numeric: tabular-nums; }
  .kinds { justify-self: start; }
  .chain {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px;
    border: 1px solid transparent;
    border-radius: 20px;
    background:
      linear-gradient(90deg, var(--a-accent-soft), var(--a-surface)) padding-box,
      linear-gradient(170deg, color-mix(in srgb, var(--a-accent) 55%, transparent), rgba(255, 255, 255, 0.04)) border-box;
    color: var(--a-fg);
  }
  .chain:hover, .chain:focus-visible { background: linear-gradient(90deg, color-mix(in srgb, var(--a-accent) 24%, transparent), var(--a-surface)) padding-box, linear-gradient(170deg, var(--a-accent), rgba(255, 255, 255, 0.06)) border-box; }
  .chain b { font-family: var(--a-display); font-size: 1.3rem; font-weight: 800; text-transform: uppercase; }
  .list { display: grid; gap: 10px; list-style: none; }
  @media (min-width: 1100px) { .list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .fix { display: grid; gap: 12px; }
  .who { font-size: 1.05rem; }
  .ctx { margin-top: -8px; font-size: 0.82rem; color: var(--a-dim); }
  p.note { font-size: 0.9rem; font-style: italic; }
  audio { width: 100%; }
  .meta { display: grid; gap: 10px; }
  details summary { cursor: pointer; font-size: 0.85rem; color: var(--a-muted); }
  details[open] summary { margin-bottom: 10px; }
  .end { padding-top: 6px; border-top: 1px solid var(--a-line); }
</style>
