import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";
import { salonLiveState } from "../../socket/salon/admin.js";
import { healthState } from "../health/monitor.js";
import { fetchAllRows } from "./paginate.js";
import {
  WEEKS,
  LOYAL_DAYS,
  visionFromGames,
  payingClients,
  funnelFromEvents,
  playHeat,
  calmSlot,
} from "../../../shared/admin/cockpit.js";

const DAY = 24 * 3600_000;
const HEAT_DAYS = 28;
const CACHE_MS = 5 * 60_000;
const FUNNEL = [
  "soiree_creee",
  "premiere_musique",
  "partie_finie",
  "soiree_relancee",
  "qr_rejoint",
  "ecran_erreur",
];
const SERVICES = [
  ["site", "Site"],
  ["db", "Base"],
  ["realtime", "Temps réel"],
  ["deezer", "Deezer"],
  ["youtube", "YouTube"],
  ["stripe", "Paiements"],
  ["snapshots", "Sauvegarde des soirées"],
  ["media", "Titres sans musique"],
];

const cache = new Map();

async function readStats(days, now) {
  const sb = getAdminClient();
  const since = new Date(
    now - Math.max(WEEKS * 7, 2 * days) * DAY - LOYAL_DAYS * DAY,
  ).toISOString();
  const [allGames, allSubs, events, admins] = await Promise.all([
    fetchAllRows(() =>
      sb
        .schema("play")
        .from("games")
        .select("host_id, player_count, started_at, ended_at")
        .eq("source", "salon")
        .gte("started_at", since)
        .order("started_at")
        .order("id"),
    ),
    fetchAllRows(() =>
      sb
        .schema("salon")
        .from("pro_subscriptions")
        .select(
          "user_id, plan, status, current_period_end, created_at, updated_at",
        )
        .order("user_id"),
    ),
    fetchAllRows(() =>
      sb
        .schema("ops")
        .from("events")
        .select("name, props")
        .in("name", FUNNEL)
        .gte("at", new Date(now - days * DAY).toISOString())
        .order("id"),
    ),
    fetchAllRows(() =>
      sb.from("profiles").select("id").eq("role", "super_admin").order("id"),
    ),
  ]);
  // Les comptes admin (Théo et l'équipe) ne comptent ni comme hôtes ni comme clients.
  const staff = new Set(admins.map((a) => a.id));
  const games = allGames.filter((g) => !staff.has(g.host_id));
  const subs = allSubs.filter((s) => !staff.has(s.user_id));
  const heatFrom = now - HEAT_DAYS * DAY;
  const heat = playHeat(
    games.filter((g) => Date.parse(g.started_at) >= heatFrom),
  );
  return {
    vision: {
      ...visionFromGames(games, days, now),
      paying: payingClients(subs, days, now),
    },
    funnel: funnelFromEvents(events),
    heat,
    calm: calmSlot(heat, now),
  };
}

/**
 * Chiffres du Cockpit sur 7 ou 30 jours (90 pour Chiffres), gardés 5 minutes en mémoire. Base
 * injoignable : les derniers chiffres lus, sinon null (le direct reste).
 */
export async function cockpitStats(days, now = Date.now()) {
  const hit = cache.get(days);
  if (hit && now - hit.at < CACHE_MS) return hit.stats;
  try {
    const stats = await readStats(days, now);
    cache.set(days, { at: now, stats });
    return stats;
  } catch (e) {
    console.error("[cockpit] chiffres illisibles :", e?.message ?? e);
    return hit?.stats ?? null;
  }
}

/** Soirées ouvertes, celles qui appellent un admin d'abord. */
export function liveSalons() {
  const callAt = (s) =>
    s.support?.open && s.support.requestedAt ? s.support.requestedAt : Infinity;
  return Object.keys(salonRooms)
    .map(salonLiveState)
    .filter(Boolean)
    .sort((a, b) => callAt(a) - callAt(b) || b.phones - a.phones)
    .map((s) => ({
      code: s.code,
      pro: s.pro,
      proGift: s.proGift,
      phase: s.phase,
      paused: s.paused,
      outage: s.outage,
      round: s.round,
      rounds: s.rounds ?? s.maxRounds,
      players: s.players,
      phones: s.phones,
      calling: !!(s.support?.open && s.support.requestedAt),
    }));
}

/** Niveau des services qui comptent pour une soirée. */
export function servicesState() {
  const { probes } = healthState();
  return SERVICES.map(([key, label]) => ({
    key,
    label,
    level: probes[key]?.level ?? "unknown",
  }));
}

export function resetCockpitCache() {
  cache.clear();
}
