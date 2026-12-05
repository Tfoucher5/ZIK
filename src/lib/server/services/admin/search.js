import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";
import { fetchAllRows } from "./paginate.js";
import { rankedSearch } from "../../../shared/fuzzy.js";

// Ctrl+K de l'admin : titres, playlists et joueurs, tolérant aux fautes et à
// l'ordre des mots. Les listes sont lues une fois puis gardées 5 minutes en
// mémoire : une frappe ne lit jamais la base.
const TTL_MS = 5 * 60 * 1000;
const LIMIT = 5;
const CODE = /^[A-Z0-9]{6}$/;

let cache = null;

async function lists(sb) {
  const read = (schema, table, cols) =>
    fetchAllRows(() => sb.schema(schema).from(table).select(cols).order("id"));
  const [tracks, playlists, players] = await Promise.all([
    read("catalog", "tracks", "id, artist, title, year"),
    read("catalog", "custom_playlists", "id, name, track_count, is_official"),
    read("public", "profiles", "id, username"),
  ]);
  return {
    tracks: rankedSearch(tracks, ["artist", "title"]),
    playlists: rankedSearch(playlists, ["name"]),
    players: rankedSearch(players, ["username"]),
  };
}

async function index(now) {
  if (!cache || now - cache.at > TTL_MS)
    cache = { at: now, find: lists(getAdminClient()) };
  const mine = cache;
  try {
    return await mine.find;
  } catch (e) {
    // Une lecture ratée n'efface pas une lecture plus récente
    if (cache === mine) cache = null;
    throw e;
  }
}

export async function adminSearch(query, now = Date.now()) {
  const q = String(query ?? "")
    .trim()
    .slice(0, 80);
  if (!q) return { salon: null, tracks: [], playlists: [], players: [] };
  const code = q.toUpperCase();
  const live = CODE.test(code) ? salonRooms[code] : null;
  const find = await index(now);
  return {
    salon: live ? { code, phase: live.game?.phase ?? null } : null,
    tracks: find.tracks(q, LIMIT),
    playlists: find.playlists(q, LIMIT),
    players: find.players(q, LIMIT),
  };
}

/** Tests : oublie les listes gardées en mémoire. */
export function resetSearch() {
  cache = null;
}
