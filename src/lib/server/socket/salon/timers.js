// @ts-check
import { salonRooms, getIO } from "../../state.js";
import { endRound, startNextRound } from "./rounds.js";
import { clearOutage } from "./outage.js";
import { START_COUNTDOWN_S } from "../../../data/salonOptions.js";
import { dropSnapshot } from "./snapshot.js";
import { recordSalonGameEnd } from "./persist.js";
import { track } from "../../services/analytics/track.js";
import { closeJournal, record } from "./journal.js";
import { now as nowMs } from "./clock.js";
import { arm, armed, awaitsRetry, disarm, disarmAll } from "./alarms.js";
import { searching } from "./phases.js";

const SALON_CLEANUP_DELAY = 30 * 60 * 1000; // 30 min

export function scheduleCleanup(code) {
  const salon = salonRooms[code];
  if (!salon) return;
  clearTimeout(salon._cleanupTimer);
  salon._cleanupTimer = setTimeout(() => {
    // Entracte : rien ne bouge, mais la TV ou la régie est encore là
    const rooms = getIO()?.sockets.adapter.rooms;
    if (
      rooms?.get(`salon:screens:${code}`)?.size ||
      rooms?.get(`salon:ctrl:${code}`)?.size
    )
      return scheduleCleanup(code);
    const s = salonRooms[code];
    if (s) {
      clearInterval(s.game.interval);
      disarmAll(s.game);
    }
    delete salonRooms[code];
    closeJournal(s);
    dropSnapshot(code, s);
    console.log(`Salon "${code}" libere de la memoire`);
  }, SALON_CLEANUP_DELAY);
}

export function cleanupNow(
  code,
  io,
  message = "L'hôte a quitté le salon.",
  ended = false,
) {
  const salon = salonRooms[code];
  if (!salon) return;
  // Partie en cours : ses scores restent comptés
  recordSalonGameEnd(salon);
  clearTimeout(salon._cleanupTimer);
  clearTimeout(salon._hostDcTimer);
  clearTimeout(salon._ctrlLeaveTimer);
  clearInterval(salon.game.interval);
  disarmAll(salon.game);
  // ended : l'hôte a fermé la soirée lui-même, le téléphone montre l'écran
  // de fin ; une TV tombée garde le simple message
  io?.to([`salon:${code}`, `salon:wait:${code}`]).emit("salon_closed", {
    message,
    ...(ended && { ended: true }),
  });
  delete salonRooms[code];
  closeJournal(salon);
  dropSnapshot(code, salon);
  console.log(`Salon "${code}" ferme`);
}

// Called when the host signals that the music is actually playing.
// Also called by a fallback timeout if no signal arrives within 5s.
export function startTimer(code, io) {
  const salon = salonRooms[code];
  if (
    !salon ||
    salon.game.phase !== "round" ||
    salon.game.interval ||
    salon.game.paused ||
    awaitsRetry(salon.game) ||
    searching(salon.game)
  )
    return;
  const game = salon.game;
  const duration =
    game.special === "sprint"
      ? Math.max(10, Math.round(salon.settings.roundDuration / 2))
      : salon.settings.roundDuration;

  disarm(game, "musicReady");
  game.skipStreak = 0;
  clearOutage(salon, io);
  game.startTime = nowMs();
  game.endsAt = game.startTime + duration * 1000;
  game.timerValue = duration;
  game.timerMax = duration;
  game.timerActive = true;
  // Salons d'avant la mesure : sans createdAt, rien à compter
  if (salon.createdAt && !salon.firstMusicAt) {
    salon.firstMusicAt = game.startTime;
    track(
      "premiere_musique",
      { ms: game.startTime - salon.createdAt },
      salon.hostUserId,
    );
  }

  io.to(`salon:${code}`).emit("salon_timer_started", {
    max: duration,
    ...timerClock(game),
  });
  runTimer(code, io);
}

// Heure de fin (horloge serveur) : chaque écran compte seul et reste juste
// même s'il rate un message
export function timerClock(game) {
  const running = game.timerActive && !game.paused && game.phase === "round";
  return { endsAt: running ? game.endsAt : null, now: nowMs() };
}

// Le temps restant vient de l'heure de fin : un tick en retard ne décale rien
function runTimer(code, io) {
  const game = salonRooms[code].game;
  game.interval = setInterval(() => {
    game.timerValue = Math.max(0, Math.ceil((game.endsAt - nowMs()) / 1000));
    if (game.timerValue <= 0) endRound(code, "Temps écoulé !", io);
  }, 1000);
}

export function pauseGame(code, io) {
  const game = salonRooms[code]?.game;
  if (!game || game.paused || !["round", "summary"].includes(game.phase))
    return;
  game.paused = true;
  game.pausedAt = nowMs();
  if (game.timerActive)
    game.remainingMs = Math.max(0, game.endsAt - game.pausedAt);
  clearInterval(game.interval);
  game.interval = null;
  disarm(game, "musicReady");
  disarm(game, "break");
  game._starting = false;
  holdRound(game);
  record(salonRooms[code], "pause", { phase: game.phase });
  io.to(`salon:${code}`).emit("salon_paused", { paused: true });
}

// Pause pendant la recherche du média ou l'attente d'une panne vidéo (entre
// deux manches ou titre remplacé en pleine manche) : la manche n'a pas
// commencé, elle repart à la reprise. Sinon la TV jouerait la musique pendant
// que tout le monde voit « pause ». Gardé dans l'instantané (held).
function holdRound(game) {
  if (searching(game)) {
    // La recherche en cours devient périmée (stale() de startNextRound)
    game.gen = (game.gen ?? 0) + 1;
    game._resolving = null;
    if (game.played.at(-1) === game.currentTrack) {
      game.played.pop();
      game.sessionPlaylist.push(game.currentTrack);
    }
    game.currentRound--;
  } else if (!armed(game, "outage")) return;
  disarm(game, "outage");
  game.held = true;
}

export function clearPause(code, io) {
  const game = salonRooms[code].game;
  if (!game.paused) return false;
  game.paused = false;
  game.held = false;
  // Le temps de pause ne compte pas dans le bonus de rapidité
  game.startTime += nowMs() - game.pausedAt;
  record(salonRooms[code], "reprise", { phase: game.phase });
  io.to(`salon:${code}`).emit("salon_paused", { paused: false });
  return true;
}

export function resumeGame(code, io) {
  const salon = salonRooms[code];
  const held = salon?.game.held;
  if (!salon || !clearPause(code, io)) return;
  const game = salon.game;
  // Manche tenue : rejouée quelle que soit la phase, sans décompte en pleine
  // manche (comme un titre remplacé)
  if (held) armNext(code, io, game.phase === "summary" ? 3 : 0);
  else if (game.phase === "round") {
    if (game.timerActive) {
      game.endsAt = nowMs() + (game.remainingMs ?? game.timerValue * 1000);
      io.to(`salon:${code}`).emit("salon_timer_update", {
        max: game.timerMax,
        ...timerClock(game),
      });
      runTimer(code, io);
    } else {
      if (game.currentVideo?.audio) useAudio(code, io);
      arm(game, "musicReady", 12000, () => startTimer(code, io));
    }
  } else if (game.phase === "summary" && !salon.settings.manualNext)
    armNext(code, io, 3);
}

// La TV passe à l'extrait du titre en cours (vidéo bloquée par YouTube)
export function useAudio(code, io) {
  const { game } = salonRooms[code];
  io.to(`salon:screens:${code}`).emit("salon_use_audio", {
    audioUrl: game.currentVideo.id,
  });
}

export function revealRound(code, reason, io) {
  const game = salonRooms[code].game;
  if (awaitsRetry(game) || searching(game)) return;
  // Extrait retenu sous la pause : la TV en a besoin pour la révélation
  if (game.paused && !game.timerActive && game.currentVideo?.audio)
    useAudio(code, io);
  clearPause(code, io);
  disarm(game, "musicReady");
  endRound(code, reason, io);
}

export function nextRound(code, io) {
  const game = salonRooms[code].game;
  clearPause(code, io);
  disarm(game, "break");
  game._starting = false;
  startNextRound(code, io);
}

// Titre suivant (ou première manche) dans s secondes : l'heure de reprise
// part à tous les écrans, qui affichent le décompte
export function armNext(code, io, s, kind = "next") {
  const { game, settings } = salonRooms[code];
  disarm(game, "break");
  game._starting = false;
  if (!s) return startNextRound(code, io);
  game._starting = kind === "start";
  arm(game, "break", s * 1000, () => {
    game._starting = false;
    startNextRound(code, io);
  });
  const now = nowMs();
  // Gardé pour un écran qui rejoint pendant le décompte (join.js)
  game._break = {
    kind,
    endsAt: now + s * 1000,
    // Décompte coupé par l'hôte : l'heure de reprise part quand même (bouton
    // « Maintenant » de la TV, régie), seul le 3, 2, 1 est masqué
    ...(kind === "next" && { show: settings.countNext !== false }),
  };
  io.to(`salon:${code}`).emit("salon_countdown", { ...game._break, now });
}

// Décompte en cours pour un écran qui (re)joint : rien s'il est annulé ou passé
export function sendBreak(socket, game) {
  const now = nowMs();
  if (armed(game, "break") && game._break?.endsAt > now)
    socket.emit("salon_countdown", { ...game._break, now });
}

export const armStart = (salon, io) =>
  armNext(
    salon.code,
    io,
    salon.settings.countStart === false ? 0 : START_COUNTDOWN_S,
    "start",
  );
