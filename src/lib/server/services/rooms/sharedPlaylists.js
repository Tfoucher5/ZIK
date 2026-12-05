import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";

// Arrivée « Après ta partie » (/salon?depuis=<code>) : les playlists que
// l'hôte de cette soirée laisse reprendre, sinon rien. Jamais le nom de
// l'hôte ni du lieu : seulement des identifiants de playlists.

const DAY_MS = 24 * 60 * 60 * 1000;
const CODE = /^[A-Z0-9]{6}$/;

export async function sharedPlaylists(code, now = Date.now()) {
  if (!CODE.test(code ?? "")) return [];
  const live = salonRooms[code];
  if (live)
    return live.settings.sharePlaylists
      ? [...(live.settings.playlistIds ?? [])]
      : [];
  // Soirée fermée : la dernière partie de ce code dans les 24 h
  const { data, error } = await getAdminClient()
    .schema("play")
    .from("games")
    .select("shared_playlist_ids")
    .eq("room_id", code)
    .eq("source", "salon")
    .gte("started_at", new Date(now - DAY_MS).toISOString())
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return [];
  return data?.shared_playlist_ids ?? [];
}
