// @ts-check
import { verifyToken } from "../../middleware/auth.js";
import { getSalonNotice, salonRooms } from "../../state.js";
import {
  addPlayer,
  broadcastRoster,
  broadcastScreens,
  cleanUsername,
  getPlayerList,
  nightView,
  phoneLists,
  standings,
} from "./players.js";
import { nameTaken } from "./departed.js";
import { phoneSettings, reconnectView } from "./phoneView.js";
import { track } from "../../services/analytics/track.js";
import { restoreSalon, resumeAfterRestart } from "./snapshot.js";
import { currentTrackInfo, resumeMedia } from "./tracks.js";
import { announceNextVideo, prepareSession, settingsView } from "./session.js";
import { supportView } from "./support.js";
import { eveningView, protocolView } from "./evening.js";
import { note } from "./journal.js";
import { PROTOCOL } from "../../../shared/protocol/salon.js";
import { switchSalon } from "./leave.js";
import { dropReclaim, pendingReclaims } from "./reclaim.js";
import { scheduleCleanup, sendBreak, timerClock } from "./timers.js";
import {
  announceQueue,
  isFull,
  quitQueue,
  refuse,
  reserved,
  unqueue,
} from "./queue.js";
import { bool, key, optional, safe, str } from "../safe.js";

// key absente (TV ouverte avec le seul code) : le handler répond « réservé à l'hôte »
const SCREEN_JOIN = { code: key(64), key: optional(str(200)) };
const PLAYER_JOIN = {
  code: key(64),
  username: str(100),
  token: optional(key(200)),
  auth: optional(str(8192)),
  // Sans wait (anciens téléphones), un salon complet refuse sans file d'attente
  wait: optional(bool()),
};

// Toujours envoyée, même vide : l'annonce a pu être retirée pendant une coupure
function sendNotice(socket) {
  socket.emit("salon_notice", { message: getSalonNotice() });
}

// Arrivées : écran TV, régie, joueurs (départs dans leave.js)
export function registerJoin(socket, io) {
  // ── Écran TV : public avec le code, pilotable seulement avec la clé ──────
  safe(socket, "salon_join_host", SCREEN_JOIN, async ({ code, key }) => {
    if (!salonRooms[code]) await restoreSalon(code, io, socket);
    const salon = salonRooms[code];
    if (!salon)
      return socket.emit("salon_error", { message: "Salon introuvable." });
    if (!key || key !== salon.adminKey)
      return socket.emit("salon_error", {
        message: "Cet écran est réservé à l'hôte du salon.",
      });
    switchSalon(socket, io, code, "screen");

    if (salon._hostDcTimer) note(salon, "Hôte revenu (TV)");
    clearTimeout(salon._hostDcTimer);
    salon._hostDcTimer = null;

    socket.join(`salon:${code}`);
    socket.join(`salon:screens:${code}`);
    socket.salonCode = code;
    socket.salonRole = "screen";
    socket.salonAdmin = code;

    socket.emit("salon_host_joined", {
      pro: salon.pro,
      settings: settingsView(salon),
      players: getPlayerList(salon),
      teams: standings(salon),
      night: nightView(salon),
      evening: eveningView(salon),
      mediaCheck: salon.game.mediaCheck ?? null,
      buzzer: salon.game.buzzer ?? null,
      phase: salon.game.phase,
      paused: salon.game.paused,
      currentRound: salon.game.currentRound,
      timerMax: salon.game.timerMax ?? salon.settings.roundDuration,
      ...timerClock(salon.game),
      support: supportView(salon),
      // TV revenue (F5, relance) : la manche en cours ou sa révélation
      media: resumeMedia(salon.game),
      roundEnd: salon.game.phase === "summary" ? salon.game.lastRoundEnd : null,
      ...protocolView(salon),
    });
    sendNotice(socket);
    sendBreak(socket, salon.game);
    if (salon.game.phase === "lobby" && !salon.game.sessionPlaylist.length)
      prepareSession(code, io);
    else announceNextVideo(salon, io);
    scheduleCleanup(code);
    broadcastScreens(code, io);
    announceQueue(salon, io);
    if (salon.game.restored) resumeAfterRestart(salon, io);
  });

  // ── Régie : l'écran de pilotage, à côté de la TV ─────────────────────────
  safe(socket, "salon_join_control", SCREEN_JOIN, async ({ code, key }) => {
    if (!salonRooms[code]) await restoreSalon(code, io, socket);
    const salon = salonRooms[code];
    if (!salon)
      return socket.emit("salon_error", { message: "Salon introuvable." });
    if (!key || key !== salon.adminKey)
      return socket.emit("salon_error", {
        message: "Lien de régie invalide.",
      });
    switchSalon(socket, io, code, "control");

    if (salon._hostDcTimer) note(salon, "Hôte revenu (régie)");
    clearTimeout(salon._hostDcTimer);
    salon._hostDcTimer = null;
    clearTimeout(salon._ctrlLeaveTimer);
    socket.join(`salon:${code}`);
    socket.join(`salon:ctrl:${code}`);
    socket.salonCode = code;
    socket.salonRole = "control";
    socket.salonAdmin = code;

    const game = salon.game;
    socket.emit("salon_control_joined", {
      pro: salon.pro,
      settings: settingsView(salon),
      players: getPlayerList(salon),
      teams: standings(salon),
      night: nightView(salon),
      evening: eveningView(salon),
      mediaCheck: game.mediaCheck ?? null,
      buzzer: game.buzzer ?? null,
      phase: game.phase,
      paused: game.paused,
      currentRound: game.currentRound,
      timerVal: game.timerValue,
      timerMax: game.timerMax ?? salon.settings.roundDuration,
      timerActive: game.timerActive,
      ...timerClock(game),
      track:
        game.phase === "round" || game.phase === "summary"
          ? currentTrackInfo(salon)
          : null,
      history: game.history,
      trackCount: game.fullPlaylist.length,
      tvVolume: salon._tvVolume ?? null,
      tvSound: salon._tvSound ?? null,
      reclaims: pendingReclaims(salon),
      support: supportView(salon),
      ...protocolView(salon),
    });
    sendNotice(socket);
    sendBreak(socket, salon.game);
    scheduleCleanup(code);
    broadcastScreens(code, io);
    announceQueue(salon, io);
  });

  // ── Player joins ──────────────────────────────────────────────────────────
  safe(
    socket,
    "salon_join_player",
    PLAYER_JOIN,
    async ({ code, username, token, auth, wait }) => {
      // Compte du joueur s'il est connecté : sa fiche admin liste ses salons
      const account = auth ? await verifyToken(auth).catch(() => null) : null;
      username = cleanUsername(username);
      if (!username || username in Object.prototype)
        return socket.emit("salon_error", { message: "Pseudo requis." });

      if (!salonRooms[code]) await restoreSalon(code, io, socket);
      const salon = salonRooms[code];
      if (!salon)
        return socket.emit("salon_error", {
          message: "Salon introuvable ou expiré.",
        });
      joinPlayer(io, salon, socket, {
        username,
        token,
        userId: account?.id,
        wait,
      });
    },
  );
}

// Arrivée d'un téléphone, ou entrée d'un joueur de la file d'attente (queue.js)
export function joinPlayer(
  io,
  salon,
  socket,
  { username, token, userId, wait },
) {
  const { code } = salon;
  // En file d'un autre salon : il la quitte avant d'entrer ici
  if (socket.salonWait && socket.salonWait !== code) quitQueue(socket, io);
  if (salon.banned.has(username.toLowerCase()) || salon.banned.has(token))
    return socket.emit("salon_error", {
      message: "L'hôte t'a retiré de ce salon.",
    });

  const taken = nameTaken(salon, username);
  if (taken && taken.token !== token) {
    // Même compte ZIK : c'est bien lui, même sur un autre téléphone
    if (userId && taken.userId === userId) token = taken.token;
    // Sinon le téléphone propose « C'est toi ? » et l'hôte confirme (reclaim.js)
    else return socket.emit("salon_name_taken", { username });
  }

  // Un téléphone en file coupé garde son pseudo, même si une place est libre
  if (reserved(salon, io, username, token, socket))
    return socket.emit("salon_error", { message: "Ce pseudo est déjà pris." });
  if (!salon.players[username] && isFull(salon))
    return refuse(salon, socket, io, { username, token, userId, wait });
  if (unqueue(salon, socket, token)) announceQueue(salon, io);
  switchSalon(socket, io, code, "player", username);

  // Un retardataire entre dans la partie en cours avec 0 point, par le même
  // chemin qu'une reconnexion. Pendant le podium (gameover), il passe par le
  // join normal et attend la partie suivante.
  const late =
    !salon.players[username] &&
    salon.game.phase !== "lobby" &&
    salon.game.phase !== "gameover";
  if (late) addPlayer(salon, username, socket.id, token).scoreBeforeRound ??= 0;
  if (salon.players[username]) {
    const existing = salon.players[username];
    // Place reprise sur un autre téléphone : l'ancien est prévenu et lâché
    const old =
      existing.socketId !== socket.id &&
      io.sockets.sockets.get(existing.socketId);
    if (old) {
      old.salonCode = null;
      old.leave(`salon:${code}`);
      old.leave(`salon:players:${code}`);
      old.emit("salon_closed", {
        message: "Ta place a été reprise sur un autre appareil.",
      });
    }
    // Revenu avec son jeton : sa demande à l'hôte n'a plus lieu d'être
    dropReclaim(salon, username, io);
    clearTimeout(existing._dcTimer);
    existing._dcTimer = null;
    existing._disconnected = false;
    existing._offlineAt = null;
    existing.socketId = socket.id;
    if (userId) existing.userId = userId;

    socket.join(`salon:${code}`);
    socket.join(`salon:players:${code}`);
    socket.salonCode = code;
    socket.salonRole = "player";
    socket.salonUsername = username;

    socket.emit("salon_joined", reconnectView(salon, existing));
    if (late)
      track(
        "joueur_entre",
        { retard: true, compte: !!userId },
        salon.hostUserId,
      );
    else track("reconnexion", undefined, salon.hostUserId);
    sendNotice(socket);
    sendBreak(socket, salon.game);
    broadcastRoster(code, io);
    scheduleCleanup(code);
    return;
  }

  const player = addPlayer(salon, username, socket.id, token);
  if (userId) player.userId = userId;
  track("joueur_entre", { retard: false, compte: !!userId }, salon.hostUserId);

  socket.join(`salon:${code}`);
  socket.join(`salon:players:${code}`);
  socket.salonCode = code;
  socket.salonRole = "player";
  socket.salonUsername = username;

  socket.emit("salon_joined", {
    username,
    token: player.token,
    protocol: PROTOCOL,
    settings: phoneSettings(salon),
    team: player.team,
    ...phoneLists(salon, username),
  });
  sendNotice(socket);
  sendBreak(socket, salon.game);
  broadcastRoster(code, io);
  scheduleCleanup(code);
}
