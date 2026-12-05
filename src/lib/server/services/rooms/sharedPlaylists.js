import { getAdminClient } from "../../config.js";
import { salonRooms } from "../../state.js";

// Arrivée « Après ta partie » (/salon?depuis=<code>) : les playlists publiques
// que l'hôte d'une soirée gratuite laisse reprendre, sinon rien. Jamais le nom
// de l'hôte ni du lieu : seulement des identifiants de playlists.
// salon.shared_playlists garde le dernier choix de l'hôte, lu pendant 24 h
// après son dernier changement (la soirée peut être fermée entre-temps).

const DAY_MS = 24 * 60 * 60 * 1000;
const CODE = /^[A-Z0-9]{6}$/;
const MAX = 50;

const table = () => getAdminClient().schema("salon").from("shared_playlists");

function offered(salon) {
  if (salon.pro || !salon.settings.sharePlaylists) return [];
  return [].concat(salon.settings.playlistIds ?? []).slice(0, MAX);
}

async function write(salon, now) {
  const ids = offered(salon);
  const fail = (what, error) =>
    error &&
    console.error(`[salon] partage des playlists (${what}):`, error.message);
  if (!ids.length) {
    const { error } = await table().delete().eq("salon_code", salon.code);
    return fail("retrait", error);
  }
  const up = await table().upsert({
    salon_code: salon.code,
    playlist_ids: ids,
    updated_at: new Date(now).toISOString(),
  });
  fail("écriture", up.error);
  const old = await table()
    .delete()
    .lt("updated_at", new Date(now - DAY_MS).toISOString());
  fail("purge", old.error);
}

/**
 * Tient la ligne du salon à jour : écrite si l'hôte partage, retirée sinon.
 * Les écritures d'un même salon passent l'une après l'autre, chacune avec le
 * dernier choix de l'hôte : un Oui puis Non rapproché finit bien retiré.
 */
export function syncShared(salon, now = Date.now()) {
  salon._shareSync = (salon._shareSync ?? Promise.resolve())
    .then(() => write(salon, now))
    .catch((e) => console.error("[salon] partage des playlists:", e.message));
  return salon._shareSync;
}

async function publicOnly(ids) {
  if (!ids.length) return [];
  const { data, error } = await getAdminClient()
    .schema("catalog")
    .from("custom_playlists")
    .select("id")
    .in("id", ids)
    .or("is_public.eq.true,is_official.eq.true");
  if (error) return [];
  const ok = new Set((data ?? []).map((p) => p.id));
  return ids.filter((id) => ok.has(id));
}

export async function sharedPlaylists(code, now = Date.now()) {
  if (!CODE.test(code ?? "")) return [];
  const live = salonRooms[code];
  if (live) return publicOnly(offered(live));
  const { data, error } = await table()
    .select("playlist_ids")
    .eq("salon_code", code)
    .gte("updated_at", new Date(now - DAY_MS).toISOString())
    .maybeSingle();
  if (error) return [];
  return publicOnly((data?.playlist_ids ?? []).slice(0, MAX));
}
