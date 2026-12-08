import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";
import { deezerFetch } from "./deezerClient.js";
import { parseFeaturing } from "./trackText.js";
import { soundScore } from "../../../shared/admin/soundScore.js";

// Bac du disquaire : prépare la nuit les extraits candidats des titres à
// réparer, avec Deezer seul (décision de Théo du 05/12), jamais pendant une
// manche. Le jour, le poste « Choisir le son » les a sous la main.

const LOT = 40;
const CANDIDATES = 6;
const NIGHT = [2, 7];
const EVERY_MS = 60 * 1000;
const PAUSE_MS = 30 * 60 * 1000;
const PLAYING = ["round", "summary"];
const QUOTA = 4;
// Refus de la requête elle-même (paramètres, aucune donnée) : aucun candidat.
// Tout autre code (quota, service occupé) arrête le lot, le titre est repris
const BAD_QUERY = [500, 501, 600, 800];

// Le module est chargé deux fois (server.js et le bundle) : drapeau partagé
const lock = (globalThis.__zik_soundPrep ??= { busy: false });

const parisHour = (date) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date),
  );

export const isNight = (date = new Date()) => {
  const h = parisHour(date);
  return h >= NIGHT[0] && h < NIGHT[1];
};

const aRoundIsPlaying = () =>
  Object.values(salonRooms).some((s) => PLAYING.includes(s.game?.phase));

class DeezerDown extends Error {}

export async function candidatesOf(track) {
  const { main } = parseFeaturing(track.artist || "");
  const q = encodeURIComponent(`${main} ${track.title.split(" - ")[0]}`);
  let res;
  try {
    res = await deezerFetch(`/search?q=${q}&limit=${CANDIDATES}`, {
      bulk: true,
    });
  } catch (e) {
    throw new DeezerDown(e?.message ?? String(e));
  }
  if (res?.error && !BAD_QUERY.includes(res.error.code))
    throw new DeezerDown(
      res.error.code === QUOTA ? "Deezer quota" : `Deezer ${res.error.code}`,
    );
  const seen = new Set();
  return (res?.error ? [] : (res?.data ?? []))
    .filter((r) => /^[0-9]{1,20}$/.test(String(r.id)))
    .filter((r) => !seen.has(r.id) && seen.add(r.id))
    .map((r) => {
      const cand = {
        track_id: track.id,
        deezer_id: String(r.id),
        artist: String(r.artist?.name ?? ""),
        title: String(r.title_short ?? r.title ?? ""),
        version: r.title_version?.trim() || null,
        duration: Number.isFinite(r.duration) ? r.duration : null,
        has_preview: Boolean(r.preview),
        cover_url: r.album?.cover_medium || null,
      };
      return { ...cand, ...soundScore(track, cand) };
    })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, rank: i + 1 }));
}

// shortcut: trois écritures par titre (40 par lot), à grouper si le lot grossit.
// Les nouveaux candidats sont écrits avant de retirer les anciens : un échec
// en route ne laisse jamais le titre sans rien.
async function save(track, candidates) {
  if (candidates.length) {
    const prepared_at = new Date().toISOString();
    const { error } = await getAdminClient()
      .schema("catalog")
      .from("sound_candidates")
      .upsert(
        candidates.map((c) => ({ ...c, prepared_at })),
        { onConflict: "track_id,deezer_id" },
      );
    if (error) throw new Error(error.message);
  }
  let stale = getAdminClient()
    .schema("catalog")
    .from("sound_candidates")
    .delete()
    .eq("track_id", track.id);
  if (candidates.length)
    stale = stale.not(
      "deezer_id",
      "in",
      `(${candidates.map((c) => c.deezer_id).join(",")})`,
    );
  const del = await stale;
  if (del.error) throw new Error(del.error.message);
  const { error } = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .update({ sound_prepared_at: new Date().toISOString() })
    .eq("id", track.id);
  if (error) throw new Error(error.message);
}

async function prepareLot(limit) {
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .rpc("sound_prep_queue", { p_limit: limit });
  if (error) throw new Error(error.message);
  let prepared = 0;
  let found = 0;
  for (const track of data ?? []) {
    if (aRoundIsPlaying()) return { prepared, found, stopped: "playing" };
    let candidates;
    try {
      candidates = await candidatesOf(track);
    } catch (e) {
      if (!(e instanceof DeezerDown)) throw e;
      // Le titre n'est pas marqué, il sera repris
      console.warn("[son] Deezer indisponible :", e.message);
      return { prepared, found, stopped: "deezer" };
    }
    await save(track, candidates);
    prepared++;
    if (candidates.length) found++;
  }
  return { prepared, found, stopped: data?.length ? null : "empty" };
}

/** Prépare un lot. Renvoie { prepared, found, stopped } ; stopped dit pourquoi. */
export async function prepareSounds({ limit = LOT, force = false } = {}) {
  if (!force && !isNight()) return { prepared: 0, found: 0, stopped: "day" };
  if (lock.busy) return { prepared: 0, found: 0, stopped: "busy" };
  lock.busy = true;
  try {
    return await prepareLot(limit);
  } finally {
    lock.busy = false;
  }
}

export function nextDelay(r) {
  return ["day", "empty"].includes(r.stopped) ? PAUSE_MS : EVERY_MS;
}

export function startSoundPrep() {
  // Sur Railway seulement : un poste de dev ne fait pas de recherches en fond
  if (!process.env.RAILWAY_ENVIRONMENT_NAME) return;
  const tick = async () => {
    let r = { stopped: "error" };
    try {
      r = await prepareSounds();
      if (r.prepared)
        console.log(
          `[son] ${r.prepared} titres préparés, ${r.found} avec candidats`,
        );
    } catch (e) {
      console.warn("[son]", e?.message ?? e);
    }
    setTimeout(tick, nextDelay(r)).unref?.();
  };
  setTimeout(tick, EVERY_MS).unref?.();
}
