// @ts-check
import { verifyToken } from "../middleware/auth.js";
import {
  presence,
  roomGames,
  customRooms,
  dbRooms,
  setIO,
  getIO,
} from "../state.js";
import { safe, str } from "./safe.js";

export function registerPresence(io) {
  setIO(io);

  io.on("connection", (socket) => {
    safe(socket, "presence:hello", str(8192), async (token) => {
      const user = await verifyToken(token);
      if (!user) return;
      socket.data.presenceUserId = user.id;
      let sockets = presence.get(user.id);
      if (!sockets) {
        sockets = new Set();
        presence.set(user.id, sockets);
      }
      sockets.add(socket.id);
    });

    safe(socket, "disconnect", {}, () => {
      const uid = socket.data.presenceUserId;
      if (!uid) return;
      const sockets = presence.get(uid);
      if (sockets) {
        sockets.delete(socket.id);
        if (!sockets.size) presence.delete(uid);
      }
    });
  });
}

export function isOnline(userId) {
  return presence.has(userId);
}

// Room active (jeu classique) où joue un utilisateur connecté.
export function currentRoomOf(userId) {
  for (const [roomId, room] of Object.entries(roomGames)) {
    for (const p of Object.values(room.players || {})) {
      if (p.userId === userId && !p.isGuest && !p._dcTimer) {
        const meta = customRooms[roomId] || dbRooms[roomId];
        return {
          roomId,
          roomName: meta?.name || roomId,
          gameMode: room.game_mode || "classic",
        };
      }
    }
  }
  return null;
}

// Pousse une notification en temps réel à tous les onglets d'un utilisateur.
export function pushNotify(userId, notification) {
  const io = getIO();
  const sockets = presence.get(userId);
  if (!io || !sockets) return;
  for (const sid of sockets) io.to(sid).emit("notify", notification);
}

// Demande à tous les joueurs connectés de recharger leurs notifications.
export function refreshAllNotifications() {
  const io = getIO();
  if (!io) return;
  for (const sockets of presence.values())
    for (const sid of sockets) io.to(sid).emit("notify:refresh");
}
