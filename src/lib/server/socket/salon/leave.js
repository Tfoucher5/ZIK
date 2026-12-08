// @ts-check
import { salonRooms } from "../../state.js";
import { broadcastRoster, broadcastScreens } from "./players.js";
import { checkEveryoneDone } from "./rounds.js";
import { departPlayer } from "./departed.js";
import { cleanupNow } from "./timers.js";
import { safe } from "../safe.js";
import { note, record } from "./journal.js";
import { dropReclaimOf } from "./reclaim.js";
import { admitWaiting, leaveQueue, quitQueue } from "./queue.js";
import { now } from "./clock.js";

// Large : un PC de bar qui se met en veille ou un onglet rechargé ne doit pas
// fermer la soirée
const HOST_RECONNECT_GRACE = 10 * 60 * 1000; // 10 min
// Entre deux parties ou en pause : l'ordi de la TV peut se mettre en veille
// pendant l'entracte sans que la soirée soit perdue
const HOST_IDLE_GRACE = 2 * 60 * 60 * 1000; // 2 h
// Un téléphone verrouillé le temps d'un passage au comptoir garde sa place
export const PLAYER_RECONNECT_GRACE = 10 * 60 * 1000; // 10 min
const LOBBY_RECONNECT_GRACE = 30 * 1000;
export const CONTROL_LEAVE_DELAY = 5000;

// Joueur hors ligne : sa place l'attend le temps du délai de grâce
export function scheduleDeparture(
  salon,
  username,
  io,
  delay = PLAYER_RECONNECT_GRACE,
) {
  const player = salon.players[username];
  player._disconnected = true;
  player._offlineAt ??= now();
  player.socketId = null;
  clearTimeout(player._dcTimer);
  player._dcTimer = setTimeout(() => {
    const s = salonRooms[salon.code];
    if (s?.players[username] !== player) return;
    // Partie lancée pendant les 30 s du lobby : délai de grâce d'une partie
    if (delay === LOBBY_RECONNECT_GRACE && s.game.phase !== "lobby")
      return scheduleDeparture(s, username, io);
    departPlayer(s, username);
    broadcastRoster(salon.code, io);
    admitWaiting(s, io);
  }, delay);
}

// Départs : écran TV, régie, joueurs
export function registerLeave(socket, io) {
  // Le téléphone ne veut plus attendre une place : il ne coupe qu'à l'accusé
  safe(socket, "salon_queue_leave", {}, (_, ack) => {
    quitQueue(socket, io);
    ack();
  });

  safe(socket, "disconnect", {}, () => {
    dropReclaimOf(socket, io);
    leaveQueue(socket, io);
    leaveSalon(socket, io);
  });
}

const ROOMS = ["", "screens:", "ctrl:", "players:"];

// Le socket quitte son salon (déconnexion, ou un autre salon rejoint) : il
// sort de toutes ses salles et son départ suit les règles d'une déconnexion
function leaveSalon(socket, io) {
  const { salonCode: code, salonRole: role, salonUsername: username } = socket;
  if (!code) return;
  for (const r of ROOMS) socket.leave(`salon:${r}${code}`);
  socket.salonCode = socket.salonRole = null;
  socket.salonUsername = socket.salonAdmin = null;
  const salon = salonRooms[code];
  if (!salon) return;
  record(salon, "ecran_parti", { role, pseudo: username ?? undefined });

  if (role === "screen" || role === "control") {
    // Un écran de moins : la régie doit le voir tout de suite.
    if (role === "screen") broadcastScreens(code, io);
    // Régie rechargée : le badge de la TV ne clignote pas
    else {
      clearTimeout(salon._ctrlLeaveTimer);
      salon._ctrlLeaveTimer = setTimeout(
        () => broadcastScreens(code, io),
        CONTROL_LEAVE_DELAY,
      );
    }
    // Le salon ferme quand plus aucun écran ni régie n'est connecté
    const rooms = io.sockets.adapter.rooms;
    const left =
      (rooms.get(`salon:screens:${code}`)?.size ?? 0) +
      (rooms.get(`salon:ctrl:${code}`)?.size ?? 0);
    if (left > 0) return;
    clearTimeout(salon._hostDcTimer);
    note(salon, "Hôte déconnecté : plus de TV ni de régie");
    const idle =
      salon.game.paused ||
      salon.game.phase === "lobby" ||
      salon.game.phase === "gameover";
    salon._hostDcTimer = setTimeout(
      () => cleanupNow(code, io),
      idle ? HOST_IDLE_GRACE : HOST_RECONNECT_GRACE,
    );
  } else if (role === "player") {
    const player = username && salon.players[username];
    // Ce téléphone a déjà été remplacé par une reconnexion
    if (!player || player.socketId !== socket.id) return;

    // Dans le lobby : retiré tout de suite, il peut revenir avec le même pseudo.
    // Si des joueurs attendent, un rechargement ne leur cède pas la place.
    if (salon.game.phase === "lobby" && salon.waiting?.length) {
      scheduleDeparture(salon, username, io, LOBBY_RECONNECT_GRACE);
      broadcastRoster(code, io);
      return;
    }
    if (salon.game.phase === "lobby") {
      departPlayer(salon, username);
      broadcastRoster(code, io);
      admitWaiting(salon, io);
      return;
    }

    // En partie : score et état gardés le temps du délai de grâce
    scheduleDeparture(salon, username, io);
    broadcastRoster(code, io);
    // Son absence peut suffire à clore la manche
    checkEveryoneDone(code, io);
  }
}

// Un socket ne pilote ni ne joue deux salons à la fois : avant d'entrer
// ailleurs, ou sous un autre rôle ou pseudo, il quitte l'ancien
export function switchSalon(socket, io, code, role, username = null) {
  const same =
    socket.salonCode === code &&
    socket.salonRole === role &&
    (role !== "player" || socket.salonUsername === username);
  if (same) return;
  if (socket.salonCode) {
    dropReclaimOf(socket, io);
    leaveSalon(socket, io);
  }
  record(salonRooms[code], "ecran_arrive", {
    role,
    pseudo: username ?? undefined,
  });
}
