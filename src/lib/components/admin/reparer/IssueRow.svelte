<script>
  import { ago } from '#lib/shared/admin/stats-utils.js';
  import { ISSUE_KINDS, ISSUE_SOURCES, issueWhere } from '#lib/shared/admin/issueTally.js';

  /** Un signalement : pochette, titre, type, qui et où, phrase, nombre de fois. */
  let { issue: i, done = false, onopen } = $props();
  const where = $derived(issueWhere(i.context));
</script>

<button class="row" class:hot={!done && i.count > 2} type="button" onclick={onopen}>
  {#if i.track.cover_url}<img src={i.track.cover_url} alt="" width="56" height="56" loading="lazy" />{:else}<span class="cover">{i.track.title.slice(0, 1)}</span>{/if}
  <span class="main">
    <b class="t">{i.track.title}</b>
    <span class="sub">{i.track.artist}</span>
    <span class="meta">
      <span class="kind k-{i.kind}">{ISSUE_KINDS[i.kind].label}</span>
      {ISSUE_SOURCES[i.source]}{where ? ` · ${where}` : ''} · {ago(done ? i.resolved_at : i.updated_at)}
    </span>
    {#if i.note}<span class="note">« {i.note} »</span>{/if}
  </span>
  {#if done}
    <em class="a-tag {i.status === 'fixed' ? 'good' : ''}">{i.status === 'fixed' ? 'réglé' : 'ignoré'}</em>
  {:else if i.count > 1}
    <span class="n" title="Signalé {i.count} fois">×{i.count}</span>
  {/if}
</button>

<style>
  .row {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
    width: 100%;
    padding: 12px 14px;
    border: 1px solid transparent;
    border-radius: 18px;
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      var(--a-edge) border-box;
    color: var(--a-fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background:
      linear-gradient(var(--a-surface2), var(--a-surface2)) padding-box,
      linear-gradient(170deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.05)) border-box;
  }
  .row.hot {
    background:
      linear-gradient(var(--a-surface), var(--a-surface)) padding-box,
      linear-gradient(170deg, color-mix(in srgb, var(--a-bad) 70%, transparent), rgba(255, 255, 255, 0.04)) border-box;
  }
  img, .cover { width: 56px; height: 56px; border-radius: 12px; object-fit: cover; }
  .cover { display: grid; place-items: center; background: var(--a-grad); font-family: var(--a-display); font-size: 1.6rem; font-weight: 900; }
  .main { display: grid; gap: 3px; min-width: 0; }
  .t { overflow: hidden; font-size: 1.05rem; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
  .sub { overflow: hidden; color: var(--a-muted); font-size: 0.9rem; text-overflow: ellipsis; white-space: nowrap; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--a-dim); font-size: 0.8rem; }
  .kind { padding: 1px 8px; border: 1px solid var(--a-line2); border-radius: 99px; color: var(--a-fg); font-weight: 600; }
  .k-video { border-color: color-mix(in srgb, var(--a-accent) 50%, transparent); }
  .k-audio { border-color: color-mix(in srgb, var(--a-cyan) 50%, transparent); }
  .k-answer { border-color: color-mix(in srgb, var(--a-warn) 50%, transparent); }
  .note { color: var(--a-muted); font-size: 0.88rem; font-style: italic; overflow-wrap: anywhere; }
  .n { font-family: var(--a-display); font-size: clamp(1.6rem, 6vw, 2.2rem); font-weight: 900; font-variant-numeric: tabular-nums; color: var(--a-bad); }
</style>
