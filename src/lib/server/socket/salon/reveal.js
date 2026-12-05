// @ts-check
import { gamePlayers } from "./departed.js";

// Ce que la TV montre à la révélation, calculé à la fin de la manche, jamais
// avant : des pseudos et des nombres, aucun texte tapé par un joueur.

const qcm = (salon) => salon.settings.answerMode === "multiple";

function right(salon, p) {
  return qcm(salon)
    ? !!p._fullFoundCounted && p._choiceIndex === salon.game.correctChoiceIndex
    : !!p._fullFoundCounted;
}

/** Compteurs de la soirée : trouvés, premiers, série de manches trouvées. */
export function countRound(salon) {
  const g = salon.game;
  for (const p of gamePlayers(salon)) {
    const ok = right(salon, p);
    if (ok) p.stats.found++;
    if (p.username === g.firstFinder) p.stats.first++;
    p.streak = ok ? (p.streak ?? 0) + 1 : 0;
  }
}

// Le temps du plus rapide : noté à la réponse (libre, buzzer), ou celui de
// son choix (QCM, compté à la fin de la manche)
function fastest(salon, players) {
  const g = salon.game;
  if (!g.firstFinder) return null;
  const p = players.find((x) => x.username === g.firstFinder);
  const s = qcm(salon) ? p?._choiceTimeTaken : g.firstFinderS;
  return {
    username: g.firstFinder,
    s: Number.isFinite(s) ? Math.round(s * 10) / 10 : null,
  };
}

// Série en cours la plus longue (deux manches au moins), le meilleur score
// départage
function streak(players) {
  const best = players
    .filter((p) => (p.streak ?? 0) >= 2)
    .sort((a, b) => b.streak - a.streak || b.score - a.score)[0];
  return best ? { username: best.username, n: best.streak } : null;
}

export function revealFacts(salon) {
  const g = salon.game;
  const players = gamePlayers(salon).filter((p) => !p.left);
  const finders = players.filter((p) => right(salon, p));
  // « Ont trouvé » : quiconque a eu le titre ou l'artiste (feat oublié compris)
  const some = qcm(salon)
    ? finders.length
    : players.filter((p) => p.foundTitle || p.foundArtist).length;
  const mode = salon.settings.answerMode ?? "free";
  const facts = {
    mode,
    special: g.special ?? null,
    players: players.length,
    found: some,
    fastest: fastest(salon, players),
    streak: streak(players),
  };
  if (qcm(salon)) {
    facts.votes = (g.choices ?? []).map((label, i) => ({
      label,
      n: players.filter((p) => p._fullFoundCounted && p._choiceIndex === i)
        .length,
    }));
  } else {
    facts.parts = {
      both: players.filter((p) => p.foundTitle && p.foundArtist).length,
      title: players.filter((p) => p.foundTitle && !p.foundArtist).length,
      artist: players.filter((p) => p.foundArtist && !p.foundTitle).length,
    };
  }
  if (mode === "buzzer")
    facts.buzzMisses = players
      .filter((p) => p._buzzMissAt)
      .sort((a, b) => a._buzzMissAt - b._buzzMissAt)
      .map((p) => p.username);
  // Personne n'a trouvé : le pseudo seul du premier à avoir « chauffé »,
  // jamais ce qu'il a écrit (Théo, 05/12)
  if (!some && !qcm(salon))
    facts.closest =
      players
        .filter((p) => p._closeAt)
        .sort((a, b) => a._closeAt - b._closeAt)[0]?.username ?? null;
  return facts;
}
