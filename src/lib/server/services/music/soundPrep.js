import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";
import { deezerFetch } from "./deezerClient.js";
import { parseFeaturing } from "./trackText.js";
import { soundScore } from "../../../shared/admin/soundScore.js";

// Bac du disquaire : prépare la nuit les extraits candidats des titres à
// réparer, avec Deezer seul (décision de Théo du 05/12), jamais pendant une
// manche. Le jour, le poste « Choisir le son » les lit sans recherche.

const LOT = 40;
const CANDIDATES = 6;
const NIGHT = [2, 7];
const EVERY_MS = 60 * 1000;
const DAY_MS = 30 * 60 * 1000;
const PLAYING = ["round", "summary"];

export function parisHour(date = new Date()) {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date),
  );
}

export const isNight = (date) => {
  const h = parisHour(date);
  return h >= NIGHT[0] && h < NIGHT[1];
};

const aRoundIsPlaying = () =>
  Object.values(salonRooms).some((s) => PLAYING.includes(s.game?.phase));

export async function candidatesOf(track) {
  const { main } = parseFeaturing(track.artist || "");
  const q = encodeURIComponent(`${main} ${track.title.split(" - ")[0]}`);
  const res = await deezerFetch(`/search?q=${q}&limit=${CANDIDATES}`, {
    bulk: true,
  });
  if (res?.error) throw new Error(`Deezer ${res.error.code}`);
  const seen = new Set();
  return (res?.data ?? [])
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
        preview_url: r.preview || null,
        cover_url: r.album?.cover_medium || null,
      };
      return { ...cand, ...soundScore(track, cand) };
    })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, rank: i + 1 }));
}

async function save(track, candidates) {
  const del = await getAdminClient()
    .schema("catalog")
    .from("sound_candidates")
    .delete()
    .eq("track_id", track.id);
  if (del.error) throw new Error(del.error.message);
  if (candidates.length) {
    const ins = await getAdminClient()
      .schema("catalog")
      .from("sound_candidates")
      .insert(candidates);
    if (ins.error) throw new Error(ins.error.message);
  }
  const up = await getAdminClient()
    .schema("catalog")
    .from("tracks")
    .update({ sound_prepared_at: new Date().toISOString() })
    .eq("id", track.id);
  if (up.error) throw new Error(up.error.message);
}

/** Prépare un lot. Renvoie { prepared, found, stopped } ; stopped dit pourquoi. */
export async function prepareSounds({ limit = LOT, force = false } = {}) {
  if (!force && !isNight()) return { prepared: 0, found: 0, stopped: "day" };
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .rpc("sound_prep_queue", {
      p_limit: limit,
    });
  if (error) throw new Error(error.message);
  let prepared = 0;
  let found = 0;
  for (const track of data ?? []) {
    if (aRoundIsPlaying()) return { prepared, found, stopped: "playing" };
    let candidates;
    try {
      candidates = await candidatesOf(track);
    } catch {
      // Deezer indisponible : le titre n'est pas marqué, il sera repris
      return { prepared, found, stopped: "deezer" };
    }
    await save(track, candidates);
    prepared++;
    if (candidates.length) found++;
  }
  return { prepared, found, stopped: data?.length ? null : "empty" };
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
    setTimeout(tick, r.stopped === "day" ? DAY_MS : EVERY_MS).unref?.();
  };
  setTimeout(tick, EVERY_MS).unref?.();
}
