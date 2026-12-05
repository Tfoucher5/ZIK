import { getAdminClient } from "../../config.js";
import { escapeIlike } from "../../../shared/zikle/shared.js";
import { forgetPlaylists } from "./contenu.js";

// Admin › Catalogue : titres avec leur santé, filtres et actions en lot. Les
// jointures se font en base (catalog.admin_track_page, serveur seulement).

export const PAGE_SIZE = 50;
export const FILTERS = [
  "all",
  "repair",
  "nosound",
  "videoonly",
  "reported",
  "nocover",
  "noyear",
  "lowfound",
];
export const SORTS = ["recent", "played", "artist", "title"];
const MAX_LOT = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Paramètres de l'adresse, ramenés à des valeurs connues. */
export function catalogueQuery(params) {
  const pick = (v, list) => (list.includes(v) ? v : list[0]);
  return {
    q: String(params.get("q") ?? "")
      .trim()
      .slice(0, 80),
    filter: pick(params.get("f"), FILTERS),
    sort: pick(params.get("sort"), SORTS),
    page: Math.min(Math.max(1, parseInt(params.get("page") ?? "1") || 1), 1000),
  };
}

/** Son d'un titre pour ZIK Soirée, en mots. */
export function soundOf(t) {
  if (t.open_issues > 0) return "reported";
  if (t.preview_url || t.deezer_id) return "ok";
  return t.youtube_id ? "video" : "none";
}

export async function cataloguePage({ q, filter, sort, page }) {
  const sb = getAdminClient();
  const [rows, counts] = await Promise.all([
    sb.schema("catalog").rpc("admin_track_page", {
      p_filter: filter,
      p_q: escapeIlike(q),
      p_sort: sort,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    sb.schema("catalog").rpc("admin_track_counts").maybeSingle(),
  ]);
  const error = rows.error?.message ?? counts.error?.message ?? null;
  const list = rows.data ?? [];
  return {
    tracks: list.map(({ total, ...t }) => ({
      ...t,
      sound: soundOf(t),
      found:
        t.players_exposed > 0
          ? Math.round((100 * t.found_full) / t.players_exposed)
          : null,
    })),
    count: Number(list[0]?.total ?? 0),
    counts: Object.fromEntries(
      Object.entries(counts.data ?? {}).map(([k, v]) => [k, Number(v)]),
    ),
    error,
  };
}

/** Ajoute des titres en fin de playlist, sans doublon. */
export async function addTracksToPlaylist(playlistId, trackIds) {
  const ids = [...new Set([].concat(trackIds ?? []))].filter((id) =>
    UUID.test(String(id)),
  );
  if (!UUID.test(String(playlistId))) return { error: "Choisis une playlist." };
  if (!ids.length) return { error: "Choisis au moins un titre." };
  if (ids.length > MAX_LOT)
    return { error: `${MAX_LOT} titres au plus à la fois.` };
  const sb = getAdminClient();
  const { data: rows, error: readErr } = await sb
    .schema("catalog")
    .from("custom_playlist_tracks")
    .select("track_id, position")
    .eq("playlist_id", playlistId);
  if (readErr) return { error: readErr.message };
  const there = new Set((rows ?? []).map((r) => r.track_id));
  let next = Math.max(-1, ...(rows ?? []).map((r) => r.position ?? -1)) + 1;
  const fresh = ids.filter((id) => !there.has(id));
  if (fresh.length) {
    const { error } = await sb
      .schema("catalog")
      .from("custom_playlist_tracks")
      .insert(
        fresh.map((track_id) => ({
          playlist_id: playlistId,
          track_id,
          position: next++,
        })),
      );
    if (error) return { error: error.message };
    await forgetPlaylists([playlistId]);
  }
  return { added: fresh.length, already: ids.length - fresh.length };
}
