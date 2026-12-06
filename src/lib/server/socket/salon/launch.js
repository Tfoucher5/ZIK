// @ts-check
import { recordSalonGameStart } from "./persist.js";
import {
  adminSalon,
  broadcastRoster,
  getPlayerList,
  resetStats,
} from "./players.js";
import { prepareSession } from "./session.js";
import { closeCutGame, closeEvening } from "./evening.js";
import { emitSplit } from "./phoneView.js";
import { clearOutage } from "./outage.js";
import { armStart, clearPause } from "./timers.js";
import { safe } from "../safe.js";
import { disarm } from "./alarms.js";

// Régie : lancer la partie, ou la revanche avec les mêmes joueurs
export function registerLaunch(socket, io) {
  // ── Host starts the game ──────────────────────────────────────────────────
  safe(socket, "salon_start", {}, () => {
    const salon = adminSalon(socket);
    const g = salon?.game;
    if (!g || g.phase !== "lobby" || g._starting) return;
    // Partie déjà lancée, sa première manche se cherche : un second
    // « Lancer » remettait la manche à 0 sous la recherche en cours
    if (g._resolving && g._resolving.gen === g.gen) return;
    const code = salon.code;

    if (!salon.game.sessionPlaylist.length) prepareSession(code, io);
    salon.game.currentRound = 0;
    salon.game.history = [];
    salon.game.historyMedia = [];
    salon.game.lastRoundEnd = null;
    salon.game.replaced = null;
    resetStats(salon);
    broadcastRoster(code, io);

    closeEvening(salon, io);
    clearOutage(salon, io);
    io.to(`salon:${code}`).emit("salon_game_starting");
    recordSalonGameStart(salon);
    armStart(salon, io);
  });

  // ── Host signals music has started playing ────────────────────────────────

  // ── Host restarts the game with same players ──────────────────────────────
  safe(socket, "salon_restart", {}, () => {
    const salon = adminSalon(socket);
    if (!salon) return;
    const code = salon.code;
    if (
      (salon.game.phase !== "gameover" && salon.game.phase !== "summary") ||
      salon.game._starting
    )
      return;
    clearPause(code, io);
    // Une recherche en cours appartient à la partie d'avant
    salon.game.gen = (salon.game.gen ?? 0) + 1;

    clearInterval(salon.game.interval);
    salon.game.interval = null;
    disarm(salon.game, "break");

    closeCutGame(salon, io);
    resetStats(salon);
    broadcastRoster(code, io);
    for (const p of Object.values(salon.players)) {
      p.foundArtist = false;
      p.foundTitle = false;
      p.foundFeats = [];
      p.foundExtras = [];
      p._fullFoundCounted = false;
    }

    // Remis à zéro avant le tirage : le total annoncé est celui de la revanche.
    // Au podium, les titres de la revanche sont déjà tirés et préchargés.
    salon.game.currentRound = 0;
    if (salon.game.phase === "summary") prepareSession(code, io);
    salon.game.history = [];
    salon.game.historyMedia = [];
    salon.game.lastRoundEnd = null;
    salon.game.replaced = null;
    salon.game.firstFinder = null;
    salon.game.currentTrack = null;

    closeEvening(salon, io);
    clearOutage(salon, io);
    salon.game.skipStreak = 0;
    emitSplit(
      io,
      code,
      "salon_restarted",
      { players: getPlayerList(salon) },
      () => ({}),
    );
    recordSalonGameStart(salon);
    armStart(salon, io);
  });
}
