// @ts-check
import { salonRooms, salonJournal, healthProbes } from "../../state.js";
import { salonLiveState } from "./admin.js";
import { now as nowMs } from "./clock.js";
import { phaseOf } from "./phases.js";

// /admin/coeur : ce qui se passe dans un salon, là, maintenant. Lecture seule,
// jamais le titre ni la réponse en cours (la page peut circuler en capture).

export const codeOf = (v) => {
  const c = String(v ?? "").toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(c) ? c : null;
};

// Les 6 étapes de la frise de /admin/coeur, depuis la table des phases
/** @type {Record<import("./phases.js").Phase, string>} */
const STEP = {
  lobby: "lobby",
  intermission: "lobby",
  starting: "starting",
  resolving: "media",
  media: "media",
  outage: "media",
  round: "round",
  paused: "round",
  buzz: "round",
  summary: "summary",
  summaryPaused: "summary",
  gameover: "gameover",
};

const LABELS = {
  musicReady: "Filet du chrono",
  outage: "Nouvel essai (panne de musique)",
};
const label = (type, g) =>
  type === "break"
    ? g._break?.kind === "start"
      ? "Début de partie"
      : "Manche suivante"
    : LABELS[type];

// Minuteurs armés : échéance quand on la connaît, sinon seulement leur nom
function timers(salon) {
  const g = salon.game;
  const out = [];
  if (g.phase === "round" && g.timerActive && !g.paused && g.endsAt)
    out.push({ label: "Fin de manche", at: g.endsAt });
  for (const t of g.timers ?? [])
    out.push({ label: label(t.type, g), at: t.dueAt });
  if (salon._hostDcTimer) out.push({ label: "Départ de l'hôte", at: null });
  return out;
}

function health(now) {
  const probes = Object.values(healthProbes);
  return {
    queued: salonJournal.queue.length,
    dropped: salonJournal.dropped,
    lastFlushAt: salonJournal.lastFlushAt,
    lastError: salonJournal.lastError,
    probesOk: probes.filter((p) => p.level === "ok").length,
    probes: probes.length,
    now,
  };
}

// En QCM, _fullFoundCounted veut dire « a répondu » : juste ou non se sait à
// la réponse affichée
function finders(salon) {
  const g = salon.game;
  const players = Object.values(salon.players);
  if (salon.settings?.answerMode !== "multiple")
    return {
      found: players.filter((p) => p._fullFoundCounted).length,
      qcm: false,
    };
  const answered = players.filter((p) => p._fullFoundCounted);
  return {
    found:
      g.phase === "summary"
        ? answered.filter((p) => p._choiceIndex === g.correctChoiceIndex).length
        : answered.length,
    qcm: true,
  };
}

// Une note peut nommer un titre (« Titre injouable passé : … ») qui reviendra
// peut-être plus tard dans la soirée : le cœur n'en garde que le début
const TITLE_NOTE = /^(Titre injouable passé) :.*$/s;
const safeText = (r) =>
  r.type === "note" && r.text ? r.text.replace(TITLE_NOTE, "$1") : r.text;

export function salonHeart(code, now = nowMs()) {
  const live = code && salonLiveState(code);
  if (!live) return null;
  const salon = salonRooms[code];
  const players = Object.values(salon.players);
  return {
    code,
    pro: live.pro,
    phase: live.phase,
    step: STEP[phaseOf(salon)],
    paused: live.paused,
    outage: live.outage,
    round: live.round,
    rounds: live.rounds,
    screens: live.screens,
    controls: live.controls,
    phones: live.phones,
    players: live.players,
    ...finders(salon),
    offline: players
      .filter((p) => p._disconnected)
      .map((p) => ({ pseudo: p.username, since: p._offlineAt ?? null }))
      .sort((a, b) => (a.since ?? now) - (b.since ?? now)),
    support: live.support,
    seq: salon.journalSeq ?? 0,
    feed: (salon._journalTail ?? []).map((r) => ({
      seq: r.seq,
      t: Date.parse(r.at),
      type: r.type,
      text: safeText(r),
      data: r.data,
    })),
    timers: timers(salon),
    health: health(now),
  };
}

const callOrder = (s) => (s.calling ? s.calledAt : Number.MAX_SAFE_INTEGER);

/** Les salons ouverts, ceux qui appellent d'abord. */
// Un salon dont l'état ne se lit pas ne cache pas les autres
function tryLive(code) {
  try {
    return salonLiveState(code);
  } catch (e) {
    console.error("[coeur]", code, e?.message ?? e);
    return null;
  }
}

export function heartList() {
  return Object.keys(salonRooms)
    .map(tryLive)
    .filter(Boolean)
    .map((s) => ({
      code: s.code,
      pro: s.pro,
      phase: s.phase,
      round: s.round,
      rounds: s.rounds,
      players: s.players,
      calling: !!(
        s.support?.open &&
        s.support.requestedAt &&
        !s.support.adminJoined
      ),
      calledAt: s.support?.requestedAt ?? null,
      hostGone: !s.hostConnected,
    }))
    .sort((a, b) => callOrder(a) - callOrder(b));
}
