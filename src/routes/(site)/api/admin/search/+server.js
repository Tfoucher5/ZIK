import { json } from "@sveltejs/kit";
import { requireAdmin } from "#lib/server/middleware/adminActions.js";
import { adminSearch } from "#lib/server/services/admin/search.js";

// Une requête par frappe : la session admin (cookie) suffit, sans relire le
// profil en base à chaque fois
export async function GET({ url, locals }) {
  requireAdmin(locals);
  return json(await adminSearch(url.searchParams.get("q")));
}
