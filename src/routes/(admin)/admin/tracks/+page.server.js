import {
  adminActions,
  adminLoad,
} from "#lib/server/middleware/adminActions.js";
import { getAdminClient } from "#lib/server/config.js";
import { logAdminAction } from "#lib/server/middleware/auth.js";
import {
  addTracksToPlaylist,
  catalogueQuery,
  cataloguePage,
  PAGE_SIZE,
} from "#lib/server/services/admin/catalogue.js";

async function chargerPage({ url }) {
  const query = catalogueQuery(url.searchParams);
  return { ...query, pageSize: PAGE_SIZE, ...(await cataloguePage(query)) };
}

export const actions = adminActions({
  addToPlaylist: async ({ request, locals }) => {
    const fd = await request.formData();
    const playlistId = fd.get("playlist_id");
    const ids = fd.getAll("track_id");
    const r = await addTracksToPlaylist(playlistId, ids);
    if (r.error) return { success: false, error: r.error };
    await logAdminAction(locals.adminId, "add_tracks", playlistId, "playlist", {
      added: r.added,
      already: r.already,
      track_ids: r.ids,
    });
    return { success: true, lot: { added: r.added, already: r.already } };
  },

  editTrack: async ({ request, locals }) => {
    const fd = await request.formData();
    const id = fd.get("id");
    const artist = fd.get("artist")?.trim();
    const title = fd.get("title")?.trim();
    const coverUrl = fd.get("cover_url")?.trim() || null;
    if (!artist || !title)
      return {
        success: false,
        error: "L'artiste et le titre sont obligatoires.",
      };
    const { error: err } = await getAdminClient()
      .schema("catalog")
      .from("tracks")
      .update({ artist, title, cover_url: coverUrl })
      .eq("id", id);
    if (err) {
      return {
        success: false,
        error:
          err.code === "23505"
            ? "Un titre identique (artiste + titre) existe déjà."
            : err.message,
      };
    }
    await logAdminAction(locals.adminId, "edit_track", id, "track", {
      artist,
      title,
    });
    return { success: true };
  },

  deleteTrack: async ({ request, locals }) => {
    const fd = await request.formData();
    const id = fd.get("id");
    const sb = getAdminClient();
    const { data: track } = await sb
      .schema("catalog")
      .from("tracks")
      .select("artist, title")
      .eq("id", id)
      .single();
    const { error: err } = await sb
      .schema("catalog")
      .from("tracks")
      .delete()
      .eq("id", id);
    if (err) {
      return {
        success: false,
        error:
          err.code === "23503"
            ? "Impossible : ce titre est encore dans une playlist ou dans l'historique Zikle."
            : err.message,
      };
    }
    await logAdminAction(locals.adminId, "delete_track", id, "track", {
      artist: track?.artist,
      title: track?.title,
    });
    return { success: true, deleted: true };
  },
});

export const load = adminLoad(chargerPage);
