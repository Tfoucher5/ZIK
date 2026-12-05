import { getAdminClient } from "../../config.js";
import { logAdminAction } from "../../middleware/auth.js";
import { fetchDeezerTrackPreview, parseExpFromUrl } from "../music/deezer.js";
import { isUuid } from "../../../shared/utils.js";

// Poste « Choisir le son » : les files (Signalés, Pas de son, Sûrs à
// confirmer) avec les candidats préparés la nuit, et les choix de l'admin,
// chacun annulable. L'extrait part toujours de 0 (Théo, 05/12).

export const FILES = ["reported", "nosound", "sure"];
const PAGE = 50;
const DEEZER_ID = /^[0-9]{1,20}$/;
const SOUND_ISSUES = ["video", "audio"];
// Ce qu'un choix change sur le titre, et donc ce qu'« Annuler » remet
const UNDO_FIELDS = [
  "deezer_id",
  "deezer_checked_at",
  "preview_url",
  "preview_expires_at",
  "youtube_id",
  "video_cache_id",
  "video_refused_id",
  "video_search_at",
  "sound_skipped_at",
];

const fail = (message) => ({ error: message });

export async function deskPage(file) {
  const sb = getAdminClient();
  const [rows, counts] = await Promise.all([
    sb.schema("catalog").rpc("sound_desk", { p_file: file, p_limit: PAGE }),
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
  if (!DEEZER_ID.test(String(deezerId ?? ""))) return null;
  return fetchDeezerTrackPreview(deezerId);
}

async function readTrack(trackId) {
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .select(`title, ${UNDO_FIELDS.join(", ")}`)
    .eq("id", trackId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function patchTrack(trackId, patch) {
  const { error } = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .update(patch)
    .eq("id", trackId);
  if (error) throw new Error(error.message);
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

const pick = (track) =>
  Object.fromEntries(UNDO_FIELDS.map((k) => [k, track[k] ?? null]));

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
    undo: { trackId, before: pick(track), issueIds: issues.map((i) => i.id) },
  };
}

/** Ignore le titre dans le poste jusqu'à sa prochaine préparation. */
export async function skipSound(adminId, { trackId }) {
  if (!isUuid(trackId)) return fail("Choix invalide.");
  const track = await readTrack(trackId);
  if (!track) return fail("Titre introuvable.");
  await patchTrack(trackId, { sound_skipped_at: new Date().toISOString() });
  const issues = await closeIssues(trackId, "ignored");
  await logAdminAction(adminId, "sound_skip", trackId, "track", {});
  return {
    title: track.title,
    undo: { trackId, before: pick(track), issueIds: issues.map((i) => i.id) },
  };
}

const validBefore = (before) =>
  before &&
  typeof before === "object" &&
  UNDO_FIELDS.every(
    (k) =>
      before[k] === null ||
      (typeof before[k] === "string" && before[k].length <= 2000),
  );

/** Remet le titre comme avant le dernier choix et rouvre ses signalements. */
export async function undoSound(adminId, { trackId, before, issueIds = [] }) {
  if (
    !isUuid(trackId) ||
    !validBefore(before) ||
    !Array.isArray(issueIds) ||
    issueIds.length > 20 ||
    !issueIds.every((id) => Number.isSafeInteger(id) && id > 0)
  )
    return fail("Annulation impossible.");
  await patchTrack(trackId, pick(before));
  let reopened = 0;
  for (const id of issueIds) {
    const { error } = await getAdminClient()
      .schema("catalog")
      .from("track_issues")
      .update({ status: "open", resolved_at: null })
      .eq("id", id)
      .eq("track_id", trackId)
      .neq("status", "open");
    // 23505 : un nouveau signalement du même type est déjà ouvert, il suffit
    if (error && error.code !== "23505") throw new Error(error.message);
    if (!error) reopened++;
  }
  await logAdminAction(adminId, "sound_undo", trackId, "track", { reopened });
  return { ok: true };
}
