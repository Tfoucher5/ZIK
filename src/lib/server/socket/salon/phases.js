// @ts-check
import { ROLES } from "../../../shared/protocol/salon.js";

// Table des phases de ZIK Soirée : où en est un salon, et quelles commandes
// des écrans y ont un sens. Une commande hors de sa phase est refusée par
// safe() avant son handler, et journalisée quand elle vient de la régie ou de
// la TV. Les handlers gardent leurs propres conditions (réponse déjà donnée,
// mode buzzer, Pro…) : la table ne fait que refuser plus tôt ce qu'ils
// refusaient déjà (phases.test.js le vérifie en jouant chaque case refusée).

/**
 * @typedef {"lobby" | "intermission" | "starting" | "resolving" | "media"
 *   | "round" | "paused" | "buzz" | "summary" | "summaryPaused" | "outage"
 *   | "gameover"} Phase
 */

/** @type {readonly Phase[]} */
export const PHASES = Object.freeze([
  "lobby", // accueil, avant la première partie ou entre deux parties lancées
  "intermission", // entracte de la soirée
  "starting", // décompte avant la première manche
  "resolving", // recherche du média de la manche suivante
  "media", // manche lancée, la TV n'a pas encore dit que la musique joue
  "round", // chrono en cours
  "paused", // manche en pause
  "buzz", // manche arrêtée sur un buzz, la régie juge
  "summary", // réponse affichée entre deux manches
  "summaryPaused", // pause pendant la réponse affichée (ou manche tenue)
  "outage", // panne de musique, la partie attend et réessaie
  "gameover", // podium de la partie
]);

/**
 * @param {import("./shape.js").Salon} salon
 * @returns {Phase}
 */
export function phaseOf(salon) {
  const g = salon.game;
  if (g.phase === "round") {
    if (g.paused) return g.buzzer ? "buzz" : "paused";
    return g.timerActive ? "round" : "media";
  }
  if (g.phase === "summary" && g.paused) return "summaryPaused";
  // Décompte, recherche et panne gardent la phase d'où ils partent (accueil,
  // réponse affichée ou podium pour une revanche)
  if (g._starting) return "starting";
  if (g._resolving && g._resolving.gen === g.gen) return "resolving";
  if (g.phase === "gameover") return "gameover";
  if (g.videoOutage) return "outage";
  if (g.phase === "lobby") return salon.intermission ? "intermission" : "lobby";
  return "summary";
}

/** @type {Phase[]} */
const LIVE = ["media", "round", "paused", "buzz"];
/** @type {Phase[]} */
const BETWEEN = ["summary", "summaryPaused", "resolving", "outage"];
/** @type {Phase[]} */
const IDLE = [
  "lobby",
  "intermission",
  "gameover",
  "starting",
  "resolving",
  "outage",
];

// Phases où chaque commande peut agir. Une commande absente vaut partout.
// Chaque liste couvre tout ce que la garde de son handler accepte (phase de
// départ comprise : la panne, la recherche ou le décompte d'une revanche
// partent d'une manche, d'une réponse ou d'un podium) ; phases.test.js joue
// chaque commande dans chaque phase refusée et vérifie que rien ne bouge.
// Une commande dont la garde dépend du payload (salon_qr_big : fermer passe
// partout) reste hors de la table.
/** @type {Partial<Record<string, readonly Phase[]>>} */
export const ALLOWED = Object.freeze({
  salon_start: ["lobby", "intermission", "resolving", "outage"],
  salon_music_ready: ["media"],
  salon_video_failed: ["media", "paused", "buzz"],
  salon_submit_guess: ["round"],
  salon_submit_choice: ["round"],
  salon_buzz: ["round"],
  salon_buzz_judge: [...LIVE, "resolving", "outage"],
  salon_reveal: [...LIVE, "starting", "resolving", "outage"],
  salon_next_round: [...BETWEEN, "starting"],
  salon_pause: ["media", "round", "summary", "starting", "resolving", "outage"],
  salon_end_game: [...LIVE, ...BETWEEN, "starting"],
  salon_restart: [...BETWEEN, "gameover"],
  salon_encore: ["gameover"],
  salon_intermission: IDLE,
  salon_finale: IDLE,
  salon_pick_team: IDLE,
});

/**
 * La phase qui refuse la commande, ou null si elle peut agir
 * @param {string} name commande du contrat
 * @param {import("./shape.js").Salon} salon
 * @returns {Phase | null}
 */
export function refusedIn(name, salon) {
  if (!ALLOWED[name]) return null;
  const phase = phaseOf(salon);
  return ALLOWED[name].includes(phase) ? null : phase;
}

// Signaux que la TV envoie seule (lecteur relancé après une pause, un buzz,
// une remise en tampon) : leur refus est banal, comme une réponse arrivée
// après la fin du chrono
const AUTO = ["salon_music_ready", "salon_video_failed"];

// Seuls les gestes de la régie et de la TV refusés vont au journal
export const journalRefusal = (name) =>
  ROLES[name] === "admin" && !AUTO.includes(name);
