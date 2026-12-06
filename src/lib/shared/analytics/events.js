// @ts-check
import { normalizePath } from "./paths.js";

// Mesure d'audience anonyme : seuls ces événements sont enregistrés. Mesurer
// une fonctionnalité de plus = une ligne ici, puis mesure() côté navigateur
// (client: true) ou track() côté serveur.
// Propriétés : nom → type. Une valeur hors type est retirée, jamais de texte libre.
export const EVENTS = {
  // Navigation (page_vue compte aussi les pages /admin)
  page_vue: { client: true },
  page_quittee: { client: true, props: { ms: "ms" } },
  clic_lien: { client: true, props: { vers: "route", zone: "mot" } },
  clic_cta: { client: true, props: { nom: "mot" } },
  // Compte
  inscription_ouverte: { client: true },
  inscription_ok: { client: true },
  connexion_ok: { client: true },
  // Soirée, organisateur
  soiree_creee: { props: { pro: "oui", compte: "oui", mode: "mot" } },
  premiere_musique: { props: { ms: "ms" } },
  partie_finie: { props: { joueurs: "n", manches: "n" } },
  partie_abandonnee: { props: { joueurs: "n", manches: "n" } },
  soiree_relancee: { props: { parties: "n" } },
  // Soirée, joueur
  qr_scanne: { client: true },
  // Carte « Organiser ma soirée » vue sur le téléphone (fin de partie, fin de soirée)
  invitation_vue: { client: true, props: { ecran: "mot" } },
  qr_rejoint: { client: true, props: { ms: "ms" } },
  joueur_entre: { props: { retard: "oui", compte: "oui" } },
  reconnexion: {},
  ecran_erreur: { client: true, props: { ecran: "mot", statut: "n" } },
  // Argent
  paiement_ouvert: { client: true, props: { offre: "mot" } },
  paiement_ok: { props: { offre: "mot" } },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const int = (max) => (v) =>
  Number.isInteger(v) && v >= 0 && v <= max ? v : undefined;
const TYPES = {
  ms: int(DAY_MS),
  n: int(100_000),
  oui: (v) => (typeof v === "boolean" ? v : undefined),
  mot: (v) =>
    typeof v === "string" && /^[a-z0-9_-]{1,40}$/.test(v) ? v : undefined,
  route: (v) => normalizePath(v) ?? undefined,
};

/**
 * Propriétés retenues d'un événement connu, ou null s'il est inconnu (ou
 * réservé au serveur quand il vient du navigateur).
 */
export function cleanEvent(name, props, { client = false } = {}) {
  const def = Object.hasOwn(EVENTS, name) ? EVENTS[name] : null;
  if (!def || (client && !def.client)) return null;
  const out = {};
  if (!props || typeof props !== "object") return out;
  for (const [key, type] of Object.entries(def.props ?? {})) {
    const v = TYPES[type](props[key]);
    if (v !== undefined) out[key] = v;
  }
  return out;
}
