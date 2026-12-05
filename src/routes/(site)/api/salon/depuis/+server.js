import { json } from "@sveltejs/kit";
import { checkRateLimit } from "#lib/server/middleware/auth.js";
import { sharedPlaylists } from "#lib/server/services/rooms/sharedPlaylists.js";

/** Playlists partagées par l'hôte de la soirée d'origine (liste vide sinon). */
export async function GET({ url, request }) {
  const h = request.headers;
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for") || "unknown";
  checkRateLimit(`depuis:${ip}`, 20, 60_000);
  // Plafond global : une rafale d'adresses ne vide pas la base
  checkRateLimit("depuis:*", 600, 60_000);
  const code = (url.searchParams.get("code") ?? "").toUpperCase();
  return json({ playlistIds: await sharedPlaylists(code) });
}
