import { getAdminClient } from "../../config.js";
import { escapeIlike } from "../../../shared/zikle/shared.js";
import { forgetPlaylists } from "./contenu.js";
import { soundOf } from "../../../shared/admin/trackSound.js";
import { isUuid } from "../../../shared/utils.js";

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
const SORTS = ["recent", "played", "artist", "title"];
const MAX_LOT = 100;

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
    tracks: list.map((row) => {
      const t = { ...row };
      delete t.total;
      const seen = t.players_exposed > 0;
      return {
        ...t,
        sound: soundOf(t),
        found: seen
          ? Math.round((100 * t.found_full) / t.players_exposed)
          : null,
        // Même règle que le filtre « Peu trouvés », sur le taux exact
        low: t.players_exposed >= 10 && t.found_full < t.players_exposed * 0.4,
      };
    }),
    count: Number(list[0]?.total ?? 0),
    counts: Object.fromEntries(
      Object.entries(counts.data ?? {}).map(([k, v]) => [k, Number(v)]),
    ),
    error,
  };
}

/**
 * Ajoute des titres en fin de playlist. Un titre déjà dedans (même ajouté au
 * même moment par un autre envoi) est ignoré par la contrainte unique.
 */
export async function addTracksToPlaylist(playlistId, trackIds) {
  const ids = [...new Set([].concat(trackIds ?? []))].filter(isUuid);
  if (!isUuid(playlistId)) return { error: "Choisis une playlist." };
  if (!ids.length) return { error: "Choisis au moins un titre." };
  if (ids.length > MAX_LOT)
    return { error: `${MAX_LOT} titres au plus à la fois.` };
  const sb = getAdminClient();
  const [present, last] = await Promise.all([
    sb
      .schema("catalog")
      .from("custom_playlist_tracks")
      .select("track_id")
      .eq("playlist_id", playlistId)
      .in("track_id", ids),
    sb
      .schema("catalog")
      .from("custom_playlist_tracks")
      .select("position")
      .eq("playlist_id", playlistId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (present.error || last.error)
    return { error: "Lecture de la playlist impossible. Réessaie." };
  const there = new Set((present.data ?? []).map((r) => r.track_id));
  const fresh = ids.filter((id) => !there.has(id));
  let next = (last.data?.position ?? -1) + 1;
  if (fresh.length) {
    const { error } = await sb
      .schema("catalog")
      .from("custom_playlist_tracks")
      .upsert(
        fresh.map((track_id) => ({
          playlist_id: playlistId,
          track_id,
          position: next++,
        })),
        { onConflict: "playlist_id,track_id", ignoreDuplicates: true },
      );
    if (error) return { error: "Ajout impossible. Réessaie." };
    await forgetPlaylists([playlistId]);
  }
  return {
    added: fresh.length,
    already: ids.length - fresh.length,
    ids: fresh,
  };
}
