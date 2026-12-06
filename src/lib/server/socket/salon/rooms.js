// @ts-check
import { randomBytes } from "crypto";
import { supabase } from "../../config.js";
import { userClient } from "../../middleware/auth.js";
import { salonRooms, getIO } from "../../state.js";
import { isPro } from "../../services/pro.js";
import { FREE_MAX_TEAMS } from "../../../data/proPlans.js";
import { makeTeams, cleanTitle } from "./teams.js";
import { loadSalonTracks, buildSessionPlaylist } from "./tracks.js";
import { prefetchNextVideo, prepareSession, settingsView } from "./session.js";
import { broadcastRoster, teamLimit } from "./players.js";
import { saveSnapshot } from "./snapshot.js";
import { armNext, scheduleCleanup } from "./timers.js";
import { track } from "../../services/analytics/track.js";
import { syncShared } from "../../services/rooms/sharedPlaylists.js";
import { now, random } from "./clock.js";

const TROP_COURTES =
  "Ces playlists sont introuvables ou trop courtes : il faut au moins 3 titres au total.";

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from(
      { length: 6 },
      () => chars[Math.floor(random() * chars.length)],
    ).join("");
  } while (salonRooms[code]);
  return code;
}

export async function createSalonRoom({
  playlistIds,
  settings,
  token,
  hostUserId = null,
  origin = null,
}) {
  const client = token ? userClient(token) : supabase;
  const tracks = await loadSalonTracks(playlistIds, client);
  if (tracks.length < 3) {
    throw new Error(TROP_COURTES);
  }

  const code = generateCode();
  const pro = await isPro(hostUserId);
  const s = {
    maxRounds: Math.min(Math.max(settings.maxRounds || 10, 5), 20),
    roundDuration: Math.min(Math.max(settings.roundDuration || 30, 15), 60),
    manualNext: settings.manualNext === true,
    answerMode:
      settings.answerMode === "buzzer" && pro
        ? "buzzer"
        : settings.answerMode === "free"
          ? "free"
          : "multiple",
    specials: pro && settings.specials === true,
    buzzSound: true,
    finaleSound: true,
    countStart: true,
    countNext: true,
    showAnswerDuration: Math.min(
      Math.max(settings.showAnswerDuration || 7, 3),
      15,
    ),
    teams: makeTeams(
      pro ? settings.teamCount : Math.min(settings.teamCount, FREE_MAX_TEAMS),
    ),
    title: cleanTitle(settings.title),
    sharePlaylists: !pro && settings.sharePlaylists === true,
  };
  // Clé de la régie : seul celui qui a créé le salon peut le piloter
  const adminKey = randomBytes(9).toString("base64url");

  salonRooms[code] = {
    code,
    adminKey,
    pro,
    hostUserId,
    origin,
    createdAt: now(),
    _hostDcTimer: null,
    _cleanupTimer: null,
    settings: { ...s, playlistIds },
    players: {},
    banned: new Set(),
    game: {
      phase: "lobby",
      currentRound: 0,
      sessionPlaylist: [],
      fullPlaylist: tracks,
      currentTrack: null,
      choices: null,
      correctChoiceIndex: null,
      interval: null,
      breakTimer: null,
      musicReadyTimer: null,
      timerValue: 0,
      timerActive: false,
      startTime: 0,
      firstFinder: null,
      history: [],
      historyMedia: [],
      played: [],
      paused: false,
    },
  };

  scheduleCleanup(code);
  saveSnapshot(salonRooms[code]);
  // Aussi sans partage : efface la ligne d'une ancienne soirée au même code
  syncShared(salonRooms[code]);
  track("soiree_creee", { pro, compte: !!hostUserId, mode: s.answerMode });
  console.log(`Salon "${code}" cree`);
  return { code, key: adminKey };
}

// Phases pendant lesquelles l'hote peut changer la selection de playlists.
// "starting" est exclu : la session est en train d'etre composee.
const PLAYLIST_SWAP_PHASES = ["lobby", "gameover", "round", "summary"];

// Phases ou une partie est en cours : les manches restantes sont retirees dans
// le nouveau pool, sans toucher a celles deja jouees.
const PLAYLIST_SWAP_LIVE_PHASES = ["round", "summary"];

/**
 * Remplace le pool de titres d'un salon deja ouvert.
 * La partie suivante (salon_start ou salon_restart) tire dans le nouveau pool.
 */
export async function changeSalonPlaylists({
  code,
  playlistIds,
  token,
  userId,
  key,
}) {
  const salon = salonRooms[code];
  if (!salon) throw new Error("Cette soirée n'existe plus.");
  const isHost =
    (key && key === salon.adminKey) ||
    (salon.hostUserId && salon.hostUserId === userId);
  if (!isHost)
    throw new Error("Seul l'hôte de la soirée peut changer les playlists.");
  if (!PLAYLIST_SWAP_PHASES.includes(salon.game.phase))
    throw new Error("La partie démarre, réessayez dans un instant.");

  const client = token ? userClient(token) : supabase;
  const tracks = await loadSalonTracks(playlistIds, client);
  if (tracks.length < 3) throw new Error(TROP_COURTES);

  salon.game.fullPlaylist = tracks;
  salon.settings = { ...salon.settings, playlistIds };
  syncShared(salon);

  // En pleine partie, les manches restantes basculent sur le nouveau pool. La
  // manche en cours n'est pas interrompue : son titre a deja ete sorti de la
  // session et continue de jouer.
  const live = PLAYLIST_SWAP_LIVE_PHASES.includes(salon.game.phase);
  const remainingRounds = Math.max(
    0,
    salon.settings.maxRounds - salon.game.currentRound,
  );
  if (live) {
    salon.game.sessionPlaylist = buildSessionPlaylist(tracks, remainingRounds);
    // Le titre precharge venait de l'ancienne selection.
    salon.game.prefetchedRound = null;
    prefetchNextVideo(code, getIO());
  } else {
    prepareSession(code, getIO());
  }

  saveSnapshot(salon);
  const left = Math.min(remainingRounds, salon.game.sessionPlaylist.length);
  const room = getIO()?.to(`salon:${code}`);
  room?.emit("salon_playlists_changed", {
    playlistIds,
    trackCount: tracks.length,
    appliedNow: live,
    remainingRounds: live ? left : null,
  });
  // Le vrai total suit la nouvelle sélection, partout
  room?.emit("salon_settings", { settings: settingsView(salon) });

  return { trackCount: tracks.length, appliedNow: live, remainingRounds: left };
}

// Réglages de la régie, aussi appliqués par l'admin. allow(fonction) dit si
// une fonction Pro est permise.
export function applySettings(code, patch, io, allow) {
  const salon = salonRooms[code];
  const s = salon.settings;
  const game = salon.game;
  const idle = game.phase === "lobby" || game.phase === "gameover";
  // Sons de la TV et décomptes : pour tous, à tout moment, sans passer par
  // l'offre Pro
  const anytime = [
    "buzzSound",
    "finaleSound",
    "countStart",
    "countNext",
  ].filter((k) => k in patch);
  for (const k of anytime) s[k] = patch[k] !== false;
  // Partage des playlists avec les joueurs : soirée gratuite, à tout moment
  if ("sharePlaylists" in patch) {
    s.sharePlaylists = !salon.pro && patch.sharePlaylists === true;
    anytime.push("sharePlaylists");
    syncShared(salon);
  }
  if (anytime.length && anytime.length === Object.keys(patch).length) {
    saveSnapshot(salon);
    return io
      .to(`salon:${code}`)
      .emit("salon_settings", { settings: settingsView(salon) });
  }
  if (!idle && !allow("liveSettings")) return;
  const clamp = (v, lo, hi, d) =>
    Math.min(Math.max(Math.round(Number(v)) || d, lo), hi);

  if ("roundDuration" in patch)
    s.roundDuration = clamp(patch.roundDuration, 15, 60, s.roundDuration);
  if ("showAnswerDuration" in patch)
    s.showAnswerDuration = clamp(
      patch.showAnswerDuration,
      3,
      15,
      s.showAnswerDuration,
    );
  if ("manualNext" in patch) s.manualNext = patch.manualNext === true;
  if (idle && "answerMode" in patch) {
    if (patch.answerMode === "buzzer" && !allow("buzzer")) return;
    s.answerMode = ["multiple", "buzzer"].includes(patch.answerMode)
      ? patch.answerMode
      : "free";
  }
  if ("specials" in patch) {
    if (patch.specials && !allow("specials")) return;
    s.specials = patch.specials === true;
  }
  if ("maxRounds" in patch) {
    const n = clamp(
      patch.maxRounds,
      idle ? 5 : Math.max(5, game.currentRound),
      20,
      s.maxRounds,
    );
    if (n !== s.maxRounds) {
      s.maxRounds = n;
      if (idle) prepareSession(code, io);
      else {
        // Les titres déjà joués ne reviennent pas
        game.sessionPlaylist = buildSessionPlaylist(
          game.fullPlaylist.filter((t) => !game.played.includes(t)),
          n - game.currentRound,
        );
        game.prefetchedRound = null;
        prefetchNextVideo(code, io);
      }
    }
  }
  if (idle && "teamCount" in patch) {
    if (patch.teamCount > teamLimit(salon) && !allow("teams")) return;
    s.teams = makeTeams(patch.teamCount, s.teams);
    // On ne redistribue pas : ajouter une équipe déplaçait tout le monde
    // en tourniquet et défaisait les placements choisis. Seuls ceux dont
    // l'équipe vient de disparaître sont libérés.
    const existantes = new Set((s.teams ?? []).map((t) => t.id));
    for (const p of Object.values(salon.players)) {
      if (p.team != null && !existantes.has(p.team)) p.team = null;
    }
    broadcastRoster(code, io);
  }
  // Passage en automatique pendant l'affichage d'une réponse
  if (
    game.phase === "summary" &&
    !s.manualNext &&
    !game.breakTimer &&
    !game.paused
  )
    armNext(code, io, s.showAnswerDuration);
  saveSnapshot(salon);
  io.to(`salon:${code}`).emit("salon_settings", {
    settings: settingsView(salon),
  });
}
