import { getAdminClient } from "../../config.js";
import { logAdminAction } from "../../middleware/auth.js";
import { isUuid } from "../../../shared/utils.js";

// Annuler un choix du poste du son : seuls les champs que le choix a changés
// sont remis, et seulement si le titre n'a pas bougé depuis (une soirée a pu
// refuser une vidéo entre-temps).

export const SOUND_ISSUES = ["video", "audio"];
const str = (re) => (v) => typeof v === "string" && re.test(v);
const VIDEO = str(/^[\w-]{6,20}$/);
const DATE = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const FIELDS = {
  deezer_id: str(/^[0-9]{1,20}$/),
  deezer_checked_at: DATE,
  preview_url: str(/^https:\/\/\S{1,1990}$/),
  preview_expires_at: DATE,
  youtube_id: VIDEO,
  video_cache_id: VIDEO,
  video_cache_duration: (v) => Number.isInteger(v) && v >= 0 && v < 100000,
  video_cache_at: DATE,
  video_refused_id: VIDEO,
  video_search_at: DATE,
  sound_skipped_at: DATE,
};
export const SOUND_FIELDS = Object.keys(FIELDS);

export async function readTrack(trackId, fields = SOUND_FIELDS) {
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .select(["title", ...fields].join(", "))
    .eq("id", trackId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function patchTrack(trackId, patch) {
  const { error } = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .update(patch)
    .eq("id", trackId);
  if (error) throw new Error(error.message);
}

/** De quoi annuler : l'état d'avant et celui posé, champ par champ. */
export const undoOf = (trackId, track, patch, issues) => ({
  trackId,
  before: Object.fromEntries(
    Object.keys(patch).map((k) => [k, track[k] ?? null]),
  ),
  after: patch,
  issueIds: issues.map((i) => i.id),
});

const validChange = (o) =>
  o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).length > 0 &&
  Object.entries(o).every(
    ([k, v]) => Object.hasOwn(FIELDS, k) && (v === null || FIELDS[k](v)),
  );

const same = (k, a, b) =>
  a === b || (k.endsWith("_at") && a && b && Date.parse(a) === Date.parse(b));

export async function undoSound(adminId, { trackId, before, after, issueIds }) {
  const keys = Object.keys(before ?? {});
  if (
    !isUuid(trackId) ||
    !validChange(before) ||
    !validChange(after) ||
    keys.length !== Object.keys(after).length ||
    !keys.every((k) => Object.hasOwn(after, k)) ||
    !Array.isArray(issueIds) ||
    issueIds.length > 20 ||
    !issueIds.every((id) => Number.isSafeInteger(id) && id > 0)
  )
    return { error: "Annulation impossible." };
  const now = await readTrack(trackId, keys);
  if (!now) return { error: "Titre introuvable." };
  if (!keys.every((k) => same(k, now[k] ?? null, after[k])))
    return { error: "Le titre a changé depuis, annulation impossible." };
  await patchTrack(trackId, before);
  let reopened = 0;
  for (const id of issueIds) {
    const { error } = await getAdminClient()
      .schema("catalog")
      .from("track_issues")
      .update({ status: "open", resolved_at: null })
      .eq("id", id)
      .eq("track_id", trackId)
      .in("kind", SOUND_ISSUES)
      .neq("status", "open");
    // 23505 : un nouveau signalement du même type est déjà ouvert, il suffit
    if (error && error.code !== "23505") throw new Error(error.message);
    if (!error) reopened++;
  }
  await logAdminAction(adminId, "sound_undo", trackId, "track", { reopened });
  return { ok: true };
}
