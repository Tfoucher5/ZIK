import { json } from "@sveltejs/kit";
import { checkRateLimit } from "#lib/server/middleware/auth.js";
import { sharedPlaylists } from "#lib/server/services/rooms/sharedPlaylists.js";

/** Playlists partagées par l'hôte de la soirée d'origine (liste vide sinon). */
export async function GET({ url, request }) {
  checkRateLimit(
    request.headers.get("x-forwarded-for") || "unknown",
    20,
    60_000,
  );
  const code = (url.searchParams.get("code") ?? "").toUpperCase();
  return json({ playlistIds: await sharedPlaylists(code) });
}
