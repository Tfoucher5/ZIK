// @ts-check
import { alertAdminsSafe } from "../../services/admin/alerts.js";
import { note } from "./journal.js";
import { arm, disarm } from "./alarms.js";

// Panne vidéo (YouTube bloque le serveur, réseau coupé…) : après plusieurs
// échecs d'affilée, ce ne sont plus des titres injouables. Le 30/10, chaque
// échec consommait un titre de réserve et la partie se terminait seule en
// quelques secondes. Désormais la partie attend et réessaie, sans rien perdre.
export const OUTAGE_AFTER = 4;
const MAX_WAIT = 60;

export function holdForVideos(salon, io, retry) {
  const game = salon.game;
  // Le titre en échec repasse en fin de file : l'essai suivant en tente un autre
  if (game.currentTrack) {
    game.played = game.played.filter((t) => t !== game.currentTrack);
    game.sessionPlaylist.unshift(game.currentTrack);
  }
  // La TV peut encore signaler la vidéo ratée : ce n'est plus celle de la manche
  game.currentVideo = null;
  const retryIn = Math.min(MAX_WAIT, 10 * (game.skipStreak - OUTAGE_AFTER + 1));
  if (!game.videoOutage) {
    note(salon, "Musique en panne : la partie attend");
    alertAdminsSafe(
      "admin_errors",
      {
        title: `Salon ${salon.code} : musique en panne`,
        body: "Plusieurs titres sans vidéo ni extrait d'affilée, la partie attend et réessaie.",
        url: `/admin/salons?code=${salon.code}`,
        tag: `outage:${salon.code}`,
      },
      { throttleMs: 30 * 60 * 1000 },
    );
  }
  game.videoOutage = true;
  io.to(`salon:${salon.code}`).emit("salon_video_outage", { retryIn });
  const gen = game.gen;
  arm(game, "outage", retryIn * 1000, () => {
    if (game.gen === gen && game.videoOutage) retry();
  });
}

// Une musique joue de nouveau, la partie se termine ou repart de zéro
export function clearOutage(salon, io) {
  const game = salon.game;
  disarm(game, "outage");
  if (!game.videoOutage) return;
  game.videoOutage = false;
  note(salon, "La musique joue de nouveau");
  io.to(`salon:${salon.code}`).emit("salon_video_outage", { retryIn: null });
}
