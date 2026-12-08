<script>
  import VisionTile from './VisionTile.svelte';
  import { COCKPIT_GOALS } from '#lib/data/cockpitGoals.js';

  /** Les 3 chiffres de la vision et leurs cibles, partagés par le Cockpit et Chiffres. */
  let { vision: v, days } = $props();
  const goals = $derived(COCKPIT_GOALS[days] ?? null);
</script>

<div class="kpis">
  <VisionTile
    label="Soirées réussies"
    value={v.success.value}
    previous={v.success.previous}
    series={v.success.series}
    goal={goals?.success}
    note="Parties ZIK Soirée finies à 2 joueurs ou plus · courbe sur 12 semaines"
    href="/admin/salons"
  />
  <VisionTile
    label="Organisateurs fidèles"
    value={v.loyal.value}
    previous={v.loyal.previous}
    series={v.loyal.series}
    goal={goals?.loyal}
    note="Hôtes avec compte qui relancent une soirée sous 30 jours · 12 semaines"
    href="/admin/users"
  />
  <VisionTile
    label="Clients payants"
    value={v.paying.value}
    goal={goals?.paying}
    extra="{v.paying.passes} Pass 24 h · {v.paying.pro} abonnés Pro"
    note="Pass 24 h achetés sur la période + abonnements Pro actifs"
    href="/admin/argent"
  />
</div>

<style>
  .kpis { display: grid; gap: 16px; }
  @media (min-width: 900px) {
    .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
</style>
