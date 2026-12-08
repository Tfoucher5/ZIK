// @ts-check
import { salonRooms } from "../../state.js";
import {
  adminSalon,
  broadcastNight,
  broadcastRoster,
  nightView,
  playerOf,
  requirePro,
  staff,
} from "./players.js";
import { bool, num, optional, safe } from "../safe.js";
import { emitSplit, phoneNight } from "./phoneView.js";
import { bankNight } from "./departed.js";
import { recordSalonGameEnd } from "./persist.js";
import { PROTOCOL } from "../../../shared/protocol/salon.js";
import { now } from "./clock.js";
import { armed } from "./alarms.js";

// Entre deux parties : entracte (pour tous), podium final de la soirée (Pro)
// et QR en grand (TV et régie seulement)
export function eveningView(salon) {
  return {
    intermission: salon.intermission ?? null,
    finale: salon.finale ? nightView(salon) : null,
    qr: !!salon.qrBig,
  };
}

const idle = (salon) => ["lobby", "gameover"].includes(salon.game.phase);
// Décompte, recherche du titre ou panne vidéo : la phase n'a pas encore changé
const launching = ({ game }) =>
  !!(game._starting || game._resolving || game.videoOutage);
// Envoyé à l'arrivée de la TV et de la régie : un écran resté sur une ancienne
// version se recharge seulement à l'accueil, sans lancement ni podium de soirée
// (un podium de fin de partie rechargé perdrait ses prix)
export const protocolView = (salon) => ({
  protocol: PROTOCOL,
  calm:
    salon.game.phase === "lobby" &&
    !launching(salon) &&
    !armed(salon.game, "break") &&
    !salon.finale,
});
export const emitEvening = (salon, io) => {
  const view = eveningView(salon);
  const finale = phoneNight(view.finale);
  emitSplit(io, salon.code, "salon_evening", view, (u) => ({
    intermission: view.intermission,
    finale: finale?.(u) ?? null,
  }));
};
const emitStaff = (salon, io) =>
  staff(salon.code, io).emit("salon_evening", eveningView(salon));

// Une partie qui démarre referme l'entracte, le podium et le QR
export function closeEvening(salon, io) {
  if (!salon.intermission && !salon.finale && !salon.qrBig) return;
  const phones = salon.intermission || salon.finale;
  salon.intermission = null;
  salon.finale = false;
  salon.qrBig = false;
  if (phones) emitEvening(salon, io);
  else emitStaff(salon, io);
}

// Correction de score au podium : la partie est déjà dans le cumul de la
// soirée. Pas pendant le lancement d'une revanche (scores déjà remis à zéro,
// cumulés à sa fin) ni après une remise à zéro de la soirée
export function adjustNight(salon, player, diff, io) {
  const { phase } = salon.game;
  if (phase !== "gameover" || launching(salon) || !salon.nightGames || !diff)
    return;
  player.night = Math.max(0, (player.night ?? 0) + diff);
  broadcastNight(salon.code, io);
}

// Revanche lancée depuis le récap d'une manche : la partie coupée compte
// comme une partie terminée, en base et dans le classement de la soirée.
// Une revanche encore en lancement (aucune manche jouée) ne compte pas.
export function closeCutGame(salon, io) {
  if (salon.game.phase !== "summary" || !salon.game.history?.length) return;
  recordSalonGameEnd(salon);
  bankNight(salon);
  broadcastNight(salon.code, io);
}

export function registerEvening(socket, io) {
  safe(socket, "salon_reset_night", {}, () => {
    const salon = adminSalon(socket);
    if (!salon || !requirePro(socket, salon, "night")) return;
    for (const p of Object.values(salon.players)) p.night = 0;
    for (const d of Object.values(salon.departed ?? {})) d.night = 0;
    salon.nightGames = 0;
    io.to(`salon:${salon.code}`).emit("salon_night", { night: null });
    closeEvening(salon, io);
  });

  // Durée facultative : l'heure de reprise est indicative, rien ne redémarre seul
  safe(
    socket,
    "salon_intermission",
    { minutes: optional(num(0, 120)) },
    ({ minutes }) => {
      const salon = adminSalon(socket);
      if (!salon || !idle(salon)) return;
      const m = Math.round(Number(minutes));
      salon.intermission = {
        until: m >= 1 && m <= 120 ? now() + m * 60000 : null,
      };
      salon.finale = false;
      emitEvening(salon, io);
    },
  );

  safe(socket, "salon_finale", {}, () => {
    const salon = adminSalon(socket);
    if (!salon || !idle(salon) || !requirePro(socket, salon, "night")) return;
    if (!salon.nightGames) return;
    salon.finale = true;
    salon.intermission = null;
    salon.qrBig = false;
    emitEvening(salon, io);
  });

  safe(socket, "salon_evening_close", {}, () => {
    const salon = adminSalon(socket);
    if (salon) closeEvening(salon, io);
  });

  safe(socket, "salon_qr_big", { on: bool() }, ({ on }) => {
    const salon = adminSalon(socket);
    if (!salon || !!salon.qrBig === on) return;
    // Fermer reste toujours possible, même en pleine manche
    if (on && (!idle(salon) || launching(salon) || salon.finale)) return;
    salon.qrBig = on;
    emitStaff(salon, io);
  });

  // « Une autre ! » au podium : compté pour la TV et la régie, ne lance rien
  safe(socket, "salon_encore", { on: bool() }, ({ on }) => {
    const salon = salonRooms[socket.salonCode];
    const p = playerOf(socket);
    if (!p) return;
    if (salon.game.phase !== "gameover" || launching(salon)) return;
    if (!!p.encore === on) return;
    p.encore = on;
    broadcastRoster(salon.code, io);
  });
}
