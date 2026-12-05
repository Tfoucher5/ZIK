import { salonRooms } from "../../state.js";
import { answerText, displayString } from "../../services/music/trackText.js";
import { reportTrackIssue } from "../../services/music/trackIssues.js";
import { makeChoices, workAnswer } from "../scoring.js";
import { recordSalonGameEnd } from "./persist.js";
import { bankNight, gamePlayers } from "./departed.js";
import { saveSnapshot } from "./snapshot.js";
import { noteMediaMiss } from "../../services/health/mediaMisses.js";
import { scoreQcmRound } from "./answers.js";
import { drawSpecial } from "./specials.js";
import { SPECIAL_INTRO_MS } from "../../../data/salonOptions.js";
import { OUTAGE_AFTER, holdForVideos, clearOutage } from "./outage.js";
import { currentTrackInfo, mediaOf } from "./tracks.js";
import { resolveMedia, sourceCut } from "./media.js";
import {
  drawSpareTrack,
  prefetchNextVideo,
  prepareSession,
  roundsTotal,
  shortOfTracks,
} from "./session.js";
import {
  nightView,
  playerFullyFound,
  resetRoundFlags,
  standings,
} from "./players.js";
import { emitGameOver, emitRoundEnd } from "./phoneView.js";
import { note, record, recordGameOver, recordRoundEnd } from "./journal.js";
import { armNext, clearPause, scheduleCleanup, startTimer } from "./timers.js";

export function checkEveryoneDone(code, io) {
  const salon = salonRooms[code];
  if (!salon || salon.game.phase !== "round") return;
  // Joueurs connectés : QCM, tous ont répondu ; libre, tous ont tout trouvé
  const players = Object.values(salon.players).filter((p) => !p._disconnected);
  if (players.length === 0) return;
  const mode = salon.settings.answerMode;
  const allDone =
    mode === "buzzer"
      ? players.every((p) => p._buzzLocked)
      : mode === "multiple"
        ? players.every((p) => p._fullFoundCounted)
        : players.every((p) => playerFullyFound(p, salon.game.currentTrack));
  if (allDone) endRound(code, "Tout le monde a répondu !", io);
}

export function finishGame(code, io) {
  const salon = salonRooms[code];
  const game = salon.game;
  clearInterval(game.interval);
  game.interval = null;
  clearTimeout(game.breakTimer);
  game.breakTimer = null;
  game._starting = false;
  clearTimeout(game.musicReadyTimer);
  game.musicReadyTimer = null;
  if (game.paused) clearPause(code, io);
  game.phase = "gameover";
  game.gen = (game.gen ?? 0) + 1;
  clearOutage(salon, io);
  recordSalonGameEnd(salon);
  bankNight(salon);
  const all = gamePlayers(salon);
  const scores = all
    .map((p) => ({
      username: p.username,
      score: p.score,
      team: p.team,
      found: p.stats.found,
      first: p.stats.first,
      ...(p.left && { left: true }),
    }))
    .sort((a, b) => b.score - a.score);
  recordGameOver(salon, scores);
  emitGameOver(io, code, {
    scores,
    teams: standings(salon),
    history: game.history,
    rounds: game.history.length,
    night: nightView(salon),
  });
  saveSnapshot(salon);
  prepareSession(code, io);
  scheduleCleanup(code);
}

export function endRound(code, reason, io) {
  const salon = salonRooms[code];
  if (!salon) return;
  const game = salon.game;

  clearInterval(game.interval);
  game.interval = null;
  game.paused = false;
  game.buzzer = null;
  game.phase = "summary";

  const track = game.currentTrack;
  const answer = answerText(track);

  if (salon.settings.answerMode === "multiple") scoreQcmRound(salon, io);

  for (const p of gamePlayers(salon)) {
    const ok =
      salon.settings.answerMode === "multiple"
        ? p._fullFoundCounted && p._choiceIndex === game.correctChoiceIndex
        : p._fullFoundCounted;
    if (ok) p.stats.found++;
    if (p.username === game.firstFinder) p.stats.first++;
  }

  const scores = gamePlayers(salon)
    .map((p) => ({
      username: p.username,
      score: p.score,
      team: p.team,
      delta: p.left ? 0 : p.score - (p.scoreBeforeRound ?? 0),
      ...(p.left && { left: true }),
    }))
    .sort((a, b) => b.score - a.score);

  const roundSummary = {
    answer,
    cover: track.cover,
    reason,
    firstFinder: game.firstFinder,
    featArtists: (track.featArtists || []).map(displayString),
    work: workAnswer(track),
    scores,
    teams: standings(salon),
    correctChoiceIndex:
      salon.settings.answerMode === "multiple"
        ? game.correctChoiceIndex
        : undefined,
  };

  const entry = { answer, cover: track.cover };
  if (game.replaced) entry.replaced = game.replaced;
  game.replaced = null;
  game.history.push(entry);
  // Pour signaler un titre déjà joué depuis la régie ; ne part jamais aux téléphones
  // Même case que history : un salon repris d'un instantané plus ancien a un
  // history sans historyMedia, ses premières cases restent vides
  (game.historyMedia ??= [])[game.history.length - 1] = mediaOf(
    track,
    game.currentVideo,
  );
  game.lastRoundEnd = roundSummary;
  recordRoundEnd(salon, reason, scores);
  emitRoundEnd(io, code, roundSummary, salon.players, game.history);
  scheduleCleanup(code);
  saveSnapshot(salon);

  if (!salon.settings.manualNext)
    armNext(code, io, salon.settings.showAnswerDuration);
}

export async function startNextRound(code, io) {
  const salon = salonRooms[code];
  if (!salon) return;
  const game = salon.game;
  // Un second « suivant » pendant la recherche ne doit pas consommer un titre
  if (game._resolving && game._resolving.gen === game.gen) return;

  if (
    game.currentRound >= salon.settings.maxRounds ||
    game.sessionPlaylist.length === 0
  ) {
    finishGame(code, io);
    return;
  }

  game.currentRound++;
  game.firstFinder = null;
  game.buzzer = null;
  game.special = drawSpecial(salon);
  resetRoundFlags(salon);
  game.currentTrack = game.sessionPlaylist.pop();
  game.played.push(game.currentTrack);
  game.choices = null;
  game.correctChoiceIndex = null;

  const track = game.currentTrack;
  const gen = game.gen;
  // Relance, partie terminée ou salon fermé pendant la recherche : manche périmée
  const stale = () =>
    salonRooms[code] !== salon ||
    game.currentTrack !== track ||
    game.gen !== gen;

  try {
    const lock = { gen };
    game._resolving = lock;
    const { video, audio, safeStart } = await resolveMedia(
      salon,
      track,
    ).finally(() => {
      if (game._resolving === lock) game._resolving = null;
    });
    if (stale()) return;
    // Sans vidéo, la TV joue l'extrait audio : la manche a lieu quand même
    game.currentVideo = {
      id: video?.id ?? audio,
      start: safeStart,
      audio: !!audio,
    };
    game.phase = "round";
    record(salon, "manche", { manche: game.currentRound, audio: !!audio });
    saveSnapshot(salon);
    clearInterval(game.interval);
    game.interval = null;
    game.timerActive = false;
    game.timerValue = 0;
    game.startTime = 0;

    let choices = undefined;
    if (salon.settings.answerMode === "multiple") {
      const { choices: c, correctChoiceIndex: idx } = makeChoices(
        track,
        game.fullPlaylist,
        " - ",
      );
      game.choices = c;
      game.correctChoiceIndex = idx;
      choices = c;
    }

    // Les téléphones ne reçoivent jamais le média ni la réponse
    const publicData = {
      round: game.currentRound,
      total: roundsTotal(salon),
      choices,
      special: game.special,
      featCount: track.featArtists?.length || 0,
      extras: (track.extraAnswers || []).map((e) => ({ label: e.label })),
    };
    const roundData = {
      ...publicData,
      videoId: video?.id,
      audioUrl: audio,
      startSeconds: safeStart,
    };

    // La réponse ne part qu'à la régie : la TV est vue par toute la salle
    io.to(`salon:screens:${code}`).emit("salon_round_start", roundData);
    io.to(`salon:ctrl:${code}`).emit("salon_round_start", {
      ...roundData,
      hostInfo: currentTrackInfo(salon),
    });
    io.to(`salon:players:${code}`).emit("salon_round_start", publicData);

    // L'hôte signale le début de la musique ; filet si son lecteur ne répond
    // pas. Large : sur une connexion lente, la vidéo met du temps à démarrer.
    game.musicReadyTimer = setTimeout(
      () => startTimer(code, io),
      game.special ? SPECIAL_INTRO_MS + 12000 : 12000,
    );

    prefetchNextVideo(code, io);
  } catch (err) {
    if (stale()) return;
    console.error(`Salon skip "${track.title}":`, err.message);
    note(salon, `Titre injouable passé : ${track.artist} - ${track.title}`);
    // En panne ou source coupée, les titres ne sont pas en cause
    if (!game.videoOutage && !sourceCut())
      reportTrackIssue(
        track.id,
        "video",
        "auto",
        "Ni vidéo ni extrait en salon",
        {
          salon: code,
        },
      );
    skipTrack(code, io);
  }
}

// Titre injouable : manche non consommée, un titre de réserve le remplace
export function skipTrack(code, io) {
  const salon = salonRooms[code];
  const game = salon.game;
  clearTimeout(game.musicReadyTimer);
  // Chrono déjà lancé par le filet : il couperait la manche suivante
  clearInterval(game.interval);
  game.interval = null;
  game.timerActive = false;
  noteMediaMiss();
  // Le titre prévu pour la manche, pas les réserves essayées ensuite
  game.replaced ??= game.currentTrack && answerText(game.currentTrack);
  game.currentRound--;
  game.skipStreak = (game.skipStreak ?? 0) + 1;
  if (game.skipStreak >= OUTAGE_AFTER)
    return holdForVideos(salon, io, () => startNextRound(code, io));
  if (!drawSpareTrack(game, game.currentTrack)) shortOfTracks(salon, io);
  startNextRound(code, io);
}
