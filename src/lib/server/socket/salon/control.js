// @ts-check
import { reportTrackIssue } from "../../services/music/trackIssues.js";
import {
  adminSalon,
  broadcastRoster,
  broadcastScores,
  kickPlayer,
  requirePro,
} from "./players.js";
import { applySettings } from "./rooms.js";
import { finishGame, skipTrack } from "./rounds.js";
import { cleanTeamName } from "./teams.js";
import { previewUrl } from "./media.js";
import { forgetVideo, mediaOf } from "./tracks.js";
import { adjustNight } from "./evening.js";
import {
  cleanupNow,
  nextRound,
  pauseGame,
  resumeGame,
  revealRound,
  startTimer,
  useAudio,
} from "./timers.js";
import { int, key, num, object, optional, safe, str } from "../safe.js";
import { searching } from "./phases.js";
import { arm } from "./alarms.js";

const ADJUST_SCORE = {
  username: key(20),
  delta: optional(num(-1000, 1000)),
  score: optional(num(0, 100000)),
};

// Régie (et écran ouvert avec la clé) : pilotage de la partie
export function registerControl(socket, io) {
  safe(socket, "salon_pause", {}, () => {
    const salon = adminSalon(socket);
    if (salon) pauseGame(salon.code, io);
  });

  safe(socket, "salon_resume", {}, () => {
    const salon = adminSalon(socket);
    if (salon) resumeGame(salon.code, io);
  });

  // Révéler tout de suite, sans attendre la fin du chrono
  safe(socket, "salon_reveal", {}, () => {
    const salon = adminSalon(socket);
    if (!salon || salon.game.phase !== "round" || salon.game.held) return;
    if (!requirePro(socket, salon, "reveal")) return;
    revealRound(salon.code, "Réponse révélée", io);
  });

  safe(socket, "salon_end_game", {}, () => {
    const salon = adminSalon(socket);
    if (!salon || !["round", "summary"].includes(salon.game.phase)) return;
    if (!requirePro(socket, salon, "endGame")) return;
    finishGame(salon.code, io);
  });

  // « Fermer la soirée » : fermé tout de suite pour tout le monde, sans
  // attendre le délai prévu pour une simple déconnexion de l'hôte
  safe(socket, "salon_close", {}, () => {
    const salon = adminSalon(socket);
    if (salon) cleanupNow(salon.code, io, "L'hôte a fermé la soirée.", true);
  });

  safe(socket, "salon_kick", { username: key(20) }, ({ username }) => {
    const salon = adminSalon(socket);
    if (salon) kickPlayer(salon, username, io);
  });

  // Correction à la main par l'animateur (réponse orale acceptée, triche…)
  // `delta` ajuste au pas (boutons + et −) ; `score` fixe une valeur saisie
  // directement, hors de portée d'un delta plafonné à 1000.
  safe(
    socket,
    "salon_adjust_score",
    ADJUST_SCORE,
    ({ username, delta, score }) => {
      const salon = adminSalon(socket);
      const player = salon?.players[username];
      if (!player) return;

      const absolu = score != null;
      const v = Math.round(Number(absolu ? score : delta) || 0);
      if (absolu) {
        if (!Number.isFinite(v) || v < 0 || v > 100000) return;
      } else if (!v || Math.abs(v) > 1000) return;

      if (!requirePro(socket, salon, "score")) return;
      const before = player.score;
      player.score = absolu ? v : Math.max(0, player.score + v);
      adjustNight(salon, player, player.score - before, io);
      broadcastScores(salon.code, io);
      broadcastRoster(salon.code, io);
    },
  );

  safe(socket, "salon_update_settings", object(), (patch) => {
    const salon = adminSalon(socket);
    if (salon)
      applySettings(salon.code, patch, io, (f) => requirePro(socket, salon, f));
  });

  safe(
    socket,
    "salon_rename_team",
    { team: int(0, 99), name: str(100) },
    ({ team, name }) => {
      const salon = adminSalon(socket);
      const t = salon?.settings.teams?.find((x) => x.id === team);
      const n = cleanTeamName(name);
      if (!t || !n || !requirePro(socket, salon, "teamEdit")) return;
      t.name = n;
      broadcastRoster(salon.code, io);
    },
  );

  safe(
    socket,
    "salon_set_player_team",
    { username: key(20), team: int(0, 99) },
    ({ username, team }) => {
      const salon = adminSalon(socket);
      const player = salon?.players[username];
      if (!player || !salon.settings.teams?.some((t) => t.id === team)) return;
      if (!requirePro(socket, salon, "teamEdit")) return;
      player.team = team;
      broadcastRoster(salon.code, io);
    },
  );

  safe(socket, "salon_music_ready", {}, () => {
    const salon = adminSalon(socket);
    if (
      !salon ||
      socket.salonRole !== "screen" ||
      salon.game.phase !== "round" ||
      salon.game.timerActive ||
      salon.game.paused
    )
      return;
    startTimer(salon.code, io);
  });

  // L'écran ne peut pas lire la vidéo (supprimée, intégration bloquée) :
  // tant que la musique n'a pas démarré, un autre titre prend la place
  safe(
    socket,
    "salon_video_failed",
    { videoId: str(2000) },
    async ({ videoId }) => {
      const salon = adminSalon(socket);
      if (!salon || socket.salonRole !== "screen") return;
      const game = salon.game;
      if (
        game.phase !== "round" ||
        game.timerActive ||
        game.held ||
        searching(game) ||
        game.currentVideo?.id !== videoId
      )
        return;
      const track = game.currentTrack;
      if (game.currentVideo.audio) return skipTrack(salon.code, io);
      reportTrackIssue(track.id, "video", "auto", "Vidéo illisible en salon", {
        salon: salon.code,
        videoId,
      });
      // Vidéo bloquée par YouTube : l'extrait audio prend le relais
      game.videos?.delete(track);
      forgetVideo(track);
      const audio = await previewUrl(track);
      // L'hôte a avancé pendant l'attente : la manche en cours n'est pas en cause
      // Manche tenue par une pause entre-temps : déjà remplacée
      if (game.currentTrack !== track || game.phase !== "round" || game.held)
        return;
      if (!audio || game.timerActive) return skipTrack(salon.code, io);
      game.currentVideo = { id: audio, start: 0, audio: true };
      // En pause, l'extrait part à la reprise ou à la révélation (timers.js)
      if (game.paused) return;
      useAudio(salon.code, io);
      // Le filet repart de zéro : la TV doit d'abord charger l'extrait
      arm(game, "musicReady", 12000, () => startTimer(salon.code, io));
    },
  );

  // ── Host triggers next round (manual mode) ────────────────────────────────
  safe(socket, "salon_next_round", {}, () => {
    const salon = adminSalon(socket);
    if (!salon || salon.game.phase !== "summary") return;
    nextRound(salon.code, io);
  });

  // La régie signale une vidéo fausse ou mal calée (titre en cours, ou manche
  // déjà jouée : round) : file « Réparer » de l'admin, avec la vidéo exacte
  safe(
    socket,
    "salon_report_video",
    { reason: optional(str()), round: optional(int(1, 1000)) },
    ({ reason, round }) => {
      const salon = adminSalon(socket);
      const g = salon?.game;
      const media = round
        ? g?.historyMedia?.[round - 1]
        : ["round", "summary"].includes(g?.phase) &&
          g.currentTrack &&
          mediaOf(g.currentTrack, g.currentVideo);
      if (!media) return;
      reportTrackIssue(
        media.trackId,
        "video",
        "host",
        String(reason ?? "").slice(0, 200) || null,
        { salon: salon.code, videoId: media.videoId, start: media.start },
      );
    },
  );
}
