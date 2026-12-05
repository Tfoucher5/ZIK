import { getAdminClient } from "../../config.js";
import { logAdminAction } from "../../middleware/auth.js";
import { fetchDeezerTrackPreview, parseExpFromUrl } from "../music/deezer.js";
import { isUuid } from "../../../shared/utils.js";
import { DESK_FILES, DESK_PAGE } from "../../../shared/admin/soundDesk.js";
import { SOUND_ISSUES, readTrack, patchTrack, undoOf } from "./soundUndo.js";

export { undoSound } from "./soundUndo.js";

// Poste « Choisir le son » : les files (Signalés, Pas de son, Sûrs à
// confirmer) avec les candidats préparés la nuit, et les choix de l'admin,
// chacun annulable. L'extrait part toujours de 0 (Théo, 05/12).

export const FILES = DESK_FILES.map(([k]) => k);
const DEEZER_ID = /^[0-9]{1,20}$/;
const PREVIEW_TTL_MS = 5 * 60 * 1000;
const NO_PREVIEW_TTL_MS = 30 * 1000;
const CACHE_MAX = 500;
// Liens d'extrait gardés quelques minutes : l'écoute d'un candidat ne refait
// pas d'appel Deezer, sur le quota que les soirées partagent
const previews = new Map();

const fail = (message) => ({ error: message });

export async function deskPage(file) {
  const sb = getAdminClient();
  const [rows, counts] = await Promise.all([
    sb
      .schema("catalog")
      .rpc("sound_desk", { p_file: file, p_limit: DESK_PAGE }),
    sb.schema("catalog").rpc("sound_desk_counts").maybeSingle(),
  ]);
  return {
    tracks: rows.data ?? [],
    counts: counts.data ?? { reported: 0, nosound: 0, sure: 0 },
    error: rows.error?.message ?? counts.error?.message ?? null,
  };
}

/** Lien frais de l'extrait : celui de Deezer expire en quelques minutes. */
export async function freshPreview(deezerId) {
  const id = String(deezerId ?? "");
  if (!DEEZER_ID.test(id)) return null;
  const hit = previews.get(id);
  if (hit && hit.until > Date.now()) return hit.url;
  const url = await fetchDeezerTrackPreview(id);
  const exp = url ? parseExpFromUrl(url) : null;
  const until = url
    ? Math.min(
        Date.now() + PREVIEW_TTL_MS,
        exp ? exp * 1000 - 60_000 : Infinity,
      )
    : Date.now() + NO_PREVIEW_TTL_MS;
  if (previews.size >= CACHE_MAX) previews.clear();
  previews.set(id, { url, until });
  return url;
}

async function openIssues(trackId) {
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .from("track_issues")
    .select("id, kind")
    .eq("track_id", trackId)
    .eq("status", "open")
    .in("kind", SOUND_ISSUES);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Le titre est changé d'abord : un échec ici laisse les signalements ouverts
async function closeIssues(trackId, status) {
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .from("track_issues")
    .update({
      status,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("track_id", trackId)
    .eq("status", "open")
    .in("kind", SOUND_ISSUES)
    .select("id, kind");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Valide un candidat : l'extrait Deezer devient le son du titre. */
export async function chooseSound(adminId, { trackId, deezerId }) {
  if (!isUuid(trackId) || !DEEZER_ID.test(String(deezerId ?? "")))
    return fail("Choix invalide.");
  const { data: cand, error } = await getAdminClient()
    .schema("catalog")
    .from("sound_candidates")
    .select("deezer_id")
    .eq("track_id", trackId)
    .eq("deezer_id", deezerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!cand) return fail("Ce candidat n'existe plus, recharge la page.");
  const track = await readTrack(trackId);
  if (!track) return fail("Titre introuvable.");
  const url = await freshPreview(deezerId);
  if (!url) return fail("Deezer ne donne plus l'extrait de ce candidat.");

  const now = new Date().toISOString();
  const exp = parseExpFromUrl(url);
  const patch = {
    deezer_id: String(deezerId),
    deezer_checked_at: now,
    preview_url: url,
    preview_expires_at: exp ? new Date(exp * 1000).toISOString() : null,
  };
  // Vidéo signalée : retirée, sinon la soirée la jouerait encore avant l'extrait
  const video = track.youtube_id || track.video_cache_id;
  const dropVideo = Boolean(
    video && (await openIssues(trackId)).some((i) => i.kind === "video"),
  );
  if (dropVideo)
    Object.assign(patch, {
      youtube_id: null,
      video_cache_id: null,
      video_cache_duration: null,
      video_cache_at: null,
      video_refused_id: video,
      video_search_at: now,
    });
  await patchTrack(trackId, patch);
  const issues = await closeIssues(trackId, "fixed");
  await logAdminAction(adminId, "sound_choose", trackId, "track", {
    deezer_id: String(deezerId),
    dropVideo,
  });
  return {
    title: track.title,
    dropVideo,
    undo: undoOf(trackId, track, patch, issues),
  };
}

/** Ignore le titre dans le poste jusqu'à sa prochaine préparation. */
export async function skipSound(adminId, { trackId }) {
  if (!isUuid(trackId)) return fail("Choix invalide.");
  const track = await readTrack(trackId);
  if (!track) return fail("Titre introuvable.");
  const patch = { sound_skipped_at: new Date().toISOString() };
  await patchTrack(trackId, patch);
  const issues = await closeIssues(trackId, "ignored");
  await logAdminAction(adminId, "sound_skip", trackId, "track", {});
  return {
    title: track.title,
    undo: undoOf(trackId, track, patch, issues),
  };
}
