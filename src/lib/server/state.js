// Single source of truth for all shared runtime state.
// All objects are anchored on globalThis so they survive Vite HMR module reloads in dev.

globalThis.__zik_playlistCache = globalThis.__zik_playlistCache ?? {};
globalThis.__zik_customRooms = globalThis.__zik_customRooms ?? {};
globalThis.__zik_dbRooms = globalThis.__zik_dbRooms ?? {};
globalThis.__zik_roomGames = globalThis.__zik_roomGames ?? {};
globalThis.__zik_salonRooms = globalThis.__zik_salonRooms ?? {};
globalThis.__zik_salonQueues = globalThis.__zik_salonQueues ?? new WeakMap();
globalThis.__zik_salonCmdIds = globalThis.__zik_salonCmdIds ?? new WeakMap();
globalThis.__zik_chatHistories = globalThis.__zik_chatHistories ?? {};
globalThis.__zik_errorLog = globalThis.__zik_errorLog ?? [];
globalThis.__zik_presence = globalThis.__zik_presence ?? new Map();
globalThis.__zik_healthProbes = globalThis.__zik_healthProbes ?? {};
globalThis.__zik_opsEvents = globalThis.__zik_opsEvents ?? {};
export const newAnalytics = () => ({
  queue: [],
  oldest: null,
  dropped: 0,
  droppedSeen: 0,
  lastMs: null,
  lastError: null,
  flushing: false,
});
globalThis.__zik_analytics = globalThis.__zik_analytics ?? newAnalytics();
export const newSalonJournal = () => ({
  queue: [],
  dropped: 0,
  lastError: null,
  lastFlushAt: null,
  flushing: null,
});
globalThis.__zik_salonJournal =
  globalThis.__zik_salonJournal ?? newSalonJournal();
globalThis.__zik_salonSnapshots = globalThis.__zik_salonSnapshots ?? {
  stopping: false,
  closing: {},
  pending: {},
};

// server.js et le build SvelteKit chargent chacun leur copie des modules : tout
// ce qui passe de l'un à l'autre (sondes, webhook, mails) doit vivre ici.
export const healthProbes = globalThis.__zik_healthProbes; // sonde -> { recent, level, value, detail, at }
export const opsEvents = globalThis.__zik_opsEvents; // événement -> horodatages récents
export const analytics = globalThis.__zik_analytics; // tampon de la mesure d'audience (services/analytics)
export const salonJournal = globalThis.__zik_salonJournal; // journal des soirées en attente d'écriture (services/journal)
export const playlistCache = globalThis.__zik_playlistCache; // roomId -> Track[]
export const customRooms = globalThis.__zik_customRooms; // code   -> { id, name, emoji, tracks, ... }
export const dbRooms = globalThis.__zik_dbRooms; // code   -> { name, emoji, max_rounds, ... }
export const roomGames = globalThis.__zik_roomGames; // roomId -> { roomId, players, socketToName, ... }
export const salonCmdIds = globalThis.__zik_salonCmdIds; // salon -> commandes déjà traitées (renvoi.js)
export const salonQueues = globalThis.__zik_salonQueues; // salon -> file de commandes (actor.js)
export const salonRooms = globalThis.__zik_salonRooms; // code   -> { code, hostSocketId, settings, players, game }
export const chatHistories = globalThis.__zik_chatHistories; // roomId -> { messages: [], clearTimer: null }
export const errorLog = globalThis.__zik_errorLog; // { ts, level, msg }[]
export const presence = globalThis.__zik_presence; // userId -> Set<socketId>
// Gel du SIGTERM, effacements et reprises en cours (socket/salon/snapshot.js)
export const salonSnapshots = globalThis.__zik_salonSnapshots;

// L'instance Socket.io, pour que les endpoints HTTP puissent notifier une room.
export function setIO(io) {
  globalThis.__zik_io = io;
}
export function getIO() {
  return globalThis.__zik_io ?? null;
}

// Annonce de l'admin en cours ("" = aucune), voir services/admin/salonNotice.js
export function getSalonNotice() {
  return globalThis.__zik_salonNotice ?? "";
}
export function setSalonNotice(message) {
  globalThis.__zik_salonNotice = message;
}

const MAX_ERROR_LOG = 300;

export function pushError(level, ...args) {
  const msg = args
    .map((a) => (a instanceof Error ? a.stack || a.message : String(a)))
    .join(" ");
  globalThis.__zik_errorLog.unshift({ ts: Date.now(), level, msg });
  if (globalThis.__zik_errorLog.length > MAX_ERROR_LOG)
    globalThis.__zik_errorLog.length = MAX_ERROR_LOG;
}
