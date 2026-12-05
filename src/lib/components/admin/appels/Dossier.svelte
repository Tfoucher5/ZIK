<script>
  import DossierHeader from './DossierHeader.svelte';
  import DossierFacts from './DossierFacts.svelte';
  import DossierTimeline from './DossierTimeline.svelte';
  import DossierFeed from './DossierFeed.svelte';
  import DossierChat from './DossierChat.svelte';
  import DossierSuite from './DossierSuite.svelte';
  import { completeness, dossierFacts, dossierSummary, dossierTimeline } from '#lib/shared/admin/dossier.js';
  import { draftReply, incidentCommand } from '#lib/shared/admin/dossierText.js';

  /** Le dossier d'un appel, calculé depuis le journal de sa fenêtre. */
  let { call, events, truncated } = $props();

  const completion = $derived(completeness(events, { truncated }));
  const facts = $derived(dossierFacts(events, call, completion));
  const callSeq = $derived(events.find((e) => e.type === 'appel' && e.data?.callId === call.id)?.seq);
  const line = $derived(dossierTimeline(events, call));
  const messages = $derived(events.filter((e) => e.type === 'aide_message'));
</script>

<div class="dossier">
  <DossierHeader {call} summary={dossierSummary(events, call)} />
  <DossierFacts {facts} />
  {#if line}<DossierTimeline {line} callAt={call.requestedAt} />{/if}
  <div class="duo">
    <DossierFeed {events} {callSeq} exportHref="/admin/appels/export?id={call.id}" />
    <div class="side">
      <DossierChat {messages} />
      {#key call.id}<DossierSuite {call} draft={draftReply(call, facts, completion)} enquete={incidentCommand(call)} />{/key}
    </div>
  </div>
</div>

<style>
  .dossier, .side { display: grid; gap: 14px; align-content: start; min-width: 0; }
  .duo { display: grid; gap: 14px; }
  @media (max-width: 1099px) { .side { order: -1; } }
  @media (min-width: 1100px) { .duo { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); } }
</style>
