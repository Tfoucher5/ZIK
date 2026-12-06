// @ts-check
import { randomBytes } from "crypto";
import { salonRooms } from "../../state.js";
import { FREE_MAX_TEAMS } from "../../../data/proPlans.js";
import { teamStandings } from "./teams.js";
import { checkEveryoneDone } from "./rounds.js";
import { emitEvening, eveningView } from "./evening.js";
import { note } from "./journal.js";
import { saveSnapshot } from "./snapshot.js";
import { admitWaiting } from "./queue.js";
import {
  emitSplit,
  phoneNight,
  phoneRoster,
  phoneTeams,
  ranker,
} from "./phoneView.js";
import {
  closeDeparted,
  departed,
  gamePlayers,
  nameTaken,
  restoreDeparted,
} from "./departed.js";

/** @returns {import("./shape.js").Player} */
function makePlayer(username, socketId) {
  return {
    username,
    socketId,
    score: 0,
    night: 0,
    foundArtist: false,
    foundTitle: false,
    foundFeats: [],
    foundExtras: [],
    _fullFoundCounted: false,
    _choiceIndex: null,
    _choiceTimeTaken: null,
    team: null,
    stats: { found: 0, first: 0 },
    token: randomBytes(12).toString("base64url"),
    _lastGuessAt: 0,
  };
}

export function addPlayer(salon, username, socketId, token = null) {
  // Pas d'équipe d'office : le joueur la choisit sur son téléphone, ou l'hôte
  // la lui donne depuis la régie. Coller un arrivant dans l'équipe la moins
  // remplie cassait les tables déjà constituées.
  const player = makePlayer(username, socketId);
  restoreDeparted(salon, player, token);
  salon.players[username] = player;
  return player;
}

export function getPlayerList(salon) {
  return gamePlayers(salon).map((p) => ({
    username: p.username,
    score: p.score,
    team: p.team,
    offline: !!(p._disconnected || p.left),
    foundThisRound: !!p._fullFoundCounted,
    answeredThisRound:
      !p.left && (p.foundArtist || p.foundTitle || p.foundFeats.some(Boolean)),
    encore: !!p.encore,
    ...(p.left && { left: true }),
  }));
}

// Classement de la soirée (ZIK Pro) : cumul des parties terminées du salon
export function nightView(salon) {
  if (!salon.pro || !salon.nightGames) return null;
  const players = [
    ...Object.values(salon.players),
    ...departed(salon).filter((d) => d.night),
  ]
    .map((p) => ({
      username: p.username,
      score: p.night,
      team: p.team,
      ...(p.left && { left: true }),
    }))
    .sort((a, b) => b.score - a.score);
  return {
    games: salon.nightGames,
    players,
    teams: teamStandings(salon.settings.teams, players),
  };
}

// Équipes, soirée et salle d'attente vues d'un téléphone (salon_joined)
export function phoneLists(salon, username) {
  const evening = eveningView(salon);
  return {
    teams: phoneTeams(standings(salon)),
    night: phoneNight(nightView(salon))?.(username) ?? null,
    evening: {
      intermission: evening.intermission,
      finale: phoneNight(evening.finale)?.(username) ?? null,
    },
    roster: phoneRoster(getPlayerList(salon)),
  };
}

export function standings(salon) {
  return teamStandings(salon.settings.teams, gamePlayers(salon));
}

export function sortedScores(salon) {
  return gamePlayers(salon)
    .map((p) => ({ username: p.username, score: p.score, team: p.team }))
    .sort((a, b) => b.score - a.score);
}

// Écrans TV et régie : tout ce que les joueurs ne doivent pas recevoir
export function staff(code, io) {
  return io.to([`salon:screens:${code}`, `salon:ctrl:${code}`]);
}

/**
 * La régie voit combien de TV sont branchées (aucune, ou deux : son en
 * double), la TV voit combien de régies (badge « Régie connectée »).
 */
export function broadcastScreens(code, io) {
  const rooms = io.sockets.adapter.rooms;
  io.to(`salon:ctrl:${code}`).emit("salon_screens", {
    count: rooms.get(`salon:screens:${code}`)?.size ?? 0,
  });
  io.to(`salon:screens:${code}`).emit("salon_controls", {
    count: rooms.get(`salon:ctrl:${code}`)?.size ?? 0,
  });
}

// À 200 joueurs, chaque envoi de liste part vers 200 téléphones : au plus un
// envoi par seconde, le dernier état part à la fin de la fenêtre
const COALESCE_MS = 1000;
function coalesce(code, key, send) {
  const salon = salonRooms[code];
  if (!salon) return;
  const waits = (salon._coalesce ??= {});
  if (waits[key]) {
    waits[key].pending = true;
    return;
  }
  send(salon);
  waits[key] = { pending: false };
  setTimeout(() => {
    const again = waits[key].pending;
    delete waits[key];
    if (again && salonRooms[code] === salon) coalesce(code, key, send);
  }, COALESCE_MS);
}

export function broadcastRoster(code, io) {
  coalesce(code, "roster", (salon) => {
    const players = getPlayerList(salon);
    const teams = standings(salon);
    const roster = phoneRoster(players);
    const pTeams = phoneTeams(teams);
    emitSplit(io, code, "salon_roster", { players, teams }, (username) => ({
      roster,
      teams: pTeams,
      team: salon.players[username]?.team ?? null,
      encore: !!salon.players[username]?.encore,
    }));
  });
  // Arrivées, départs, équipes, retraits : l'instantané suit, au plus 1 par seconde
  coalesce(code, "snapshot", saveSnapshot);
}

export function broadcastNight(code, io) {
  coalesce(code, "night", (salon) => {
    const night = nightView(salon);
    const phone = phoneNight(night);
    emitSplit(io, code, "salon_night", { night }, (u) => ({
      night: phone?.(u) ?? null,
    }));
    if (salon.finale) emitEvening(salon, io);
  });
}

export function broadcastScores(code, io) {
  coalesce(code, "scores", (salon) => {
    const scores = sortedScores(salon);
    const teams = standings(salon);
    const rank = ranker(scores);
    const pTeams = phoneTeams(teams);
    emitSplit(io, code, "salon_scores_update", { scores, teams }, (u) => ({
      ranking: rank(u),
      teams: pTeams,
    }));
  });
}

// Fonction ZIK Pro : refusée aux salons gratuits, l'hôte voit l'offre
export function requirePro(socket, salon, feature) {
  if (salon.pro) return true;
  socket.emit("salon_pro_required", { feature });
  return false;
}

export function teamLimit(salon) {
  return salon.pro ? Infinity : FREE_MAX_TEAMS;
}

// Socket de la régie ou d'un écran ouvert avec la clé : seuls à piloter, et
// seulement le salon de cette clé (pas un autre code rejoint ensuite)
export function adminSalon(socket) {
  if (!socket.salonAdmin || socket.salonAdmin !== socket.salonCode) return null;
  return salonRooms[socket.salonCode] ?? null;
}

// Joueur du téléphone qui envoie : jamais la TV ni la régie (pas de pseudo),
// jamais un ancien appareil dont la place a été reprise
export function playerOf(socket) {
  if (socket.salonRole !== "player") return null;
  const salon = salonRooms[socket.salonCode];
  const player = salon?.players[socket.salonUsername];
  return player && player.socketId === socket.id ? player : null;
}

export function resetStats(salon) {
  for (const p of Object.values(salon.players)) {
    p.score = 0;
    p.stats = { found: 0, first: 0 };
    p.streak = 0;
    p.encore = false;
  }
  closeDeparted(salon);
}

export function resetRoundFlags(salon) {
  for (const p of gamePlayers(salon)) {
    p.scoreBeforeRound = p.score;
    p.foundArtist = false;
    p.foundTitle = false;
    p.foundFeats = [];
    p.foundExtras = [];
    p._fullFoundCounted = false;
    p._choiceIndex = null;
    p._choiceTimeTaken = null;
    p._buzzLocked = false;
    p._closeAt = null;
    p._buzzMissAt = null;
  }
}

// Returns true if this player has found everything for the current track
export function playerFullyFound(player, track) {
  const allFeats = (track.cleanFeatArtists || []).every(
    (_, i) => player.foundFeats[i],
  );
  const allExtras = (track.extraAnswers || []).every(
    (_, i) => player.foundExtras[i],
  );
  return player.foundArtist && player.foundTitle && allFeats && allExtras;
}

// Pseudo affiché sur la TV : court, sans caractères invisibles
export function cleanUsername(name) {
  return String(name ?? "")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, 20);
}

// Retiré par l'hôte : sort aussi du résultat, contrairement à un joueur parti
export function kickPlayer(salon, username, io) {
  const player = nameTaken(salon, username);
  if (!player) return false;
  clearTimeout(player._dcTimer);
  delete salon.players[username];
  delete salon.departed?.[player.token];
  // Ni ce pseudo ni ce téléphone ne reviennent dans la soirée
  salon.banned.add(username.toLowerCase());
  salon.banned.add(player.token);
  note(salon, `${username} retiré de la soirée`);
  const target = player.socketId && io.sockets.sockets.get(player.socketId);
  if (target) {
    target.emit("salon_kicked");
    target.leave(`salon:${salon.code}`);
    target.leave(`salon:players:${salon.code}`);
    target.salonCode = null;
  }
  broadcastRoster(salon.code, io);
  checkEveryoneDone(salon.code, io);
  admitWaiting(salon, io);
  return true;
}
