<script>
  /** Icône d'un espace de l'admin (trait, couleur du texte). */
  let { name } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
  {#if name === 'cockpit'}
    <path d="M4 17a8 8 0 1 1 16 0" /><path d="m12 17 4-5" /><path d="M3 20h18" />
  {:else if name === 'direct'}
    <rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" />
  {:else if name === 'comprendre'}
    <path d="M3 4h18l-7 8v7l-4 2v-9z" />
  {:else if name === 'reparer'}
    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
  {:else if name === 'catalogue'}
    <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" />
  {:else if name === 'jeu'}
    <rect x="2" y="7" width="20" height="11" rx="5" /><path d="M7 11v3M5.5 12.5h3" /><circle cx="16" cy="12" r="1" /><circle cx="18" cy="14" r="1" />
  {:else if name === 'clients'}
    <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
  {:else if name === 'technique'}
    <path d="M2 12h4l3-7 4 14 3-7h6" />
  {:else if name === 'reglages'}
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
  {:else}
    <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
  {/if}
</svg>

<style>
  svg {
    width: 22px;
    height: 22px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
