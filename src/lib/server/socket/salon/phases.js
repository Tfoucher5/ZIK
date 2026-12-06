// @ts-check
import { ROLES } from "../../../shared/protocol/salon.js";
import { awaitsRetry } from "./alarms.js";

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
 * Le média de la manche se cherche : rien ne doit la jouer ni la révéler
 * @param {import("./shape.js").Game} g
 */
export const searching = (g) =>
  Boolean(g._resolving && g._resolving.gen === g.gen);

/**
 * @param {import("./shape.js").Salon} salon
 * @returns {Phase}
 */
export function phaseOf(salon) {
  const g = salon.game;
  if (g.phase === "round") {
    // Panne : la manche ratée attend son nouvel essai, même en pause
    if (awaitsRetry(g)) return "outage";
    if (g.paused) return g.buzzer ? "buzz" : "paused";
    if (g.timerActive) return "round";
    // Titre remplacé en pleine manche : son remplaçant se cherche
    return searching(g) ? "resolving" : "media";
  }
  if (g.phase === "summary" && g.paused) return "summaryPaused";
  // Décompte, recherche et panne gardent la phase d'où ils partent (accueil,
  // réponse affichée ou podium pour une revanche)
  if (g._starting) return "starting";
  if (searching(g)) return "resolving";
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
// Chaque liste est exactement ce que la garde de son handler accepte : le
// décompte, la recherche et la panne gardent la phase de départ (accueil,
// réponse ou podium), d'où start à l'accueil pendant une panne ou restart
// pendant une recherche. phases.test.js joue chaque commande dans chaque état
// croisé : rien ne bouge là où la table refuse, et chaque phase permise a un
// état où le handler agit. Une commande dont la garde dépend du payload ou
// d'états impossibles (fermer le QR, reprendre) reste hors de la table.
/** @type {Partial<Record<string, readonly Phase[]>>} */
export const ALLOWED = Object.freeze({
  salon_start: ["lobby", "intermission", "outage"],
  salon_music_ready: ["media"],
  salon_video_failed: ["media", "paused", "buzz"],
  salon_submit_guess: ["round"],
  salon_submit_choice: ["round"],
  salon_buzz: ["round"],
  salon_buzz_judge: ["media", "round", "buzz"],
  salon_reveal: LIVE,
  salon_next_round: ["summary", "summaryPaused", "starting", "outage"],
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
  if (!Object.hasOwn(ALLOWED, name)) return null;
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
