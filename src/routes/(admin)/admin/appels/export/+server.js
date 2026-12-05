import { error, json } from "@sveltejs/kit";
import { requireAdmin } from "#lib/server/middleware/adminActions.js";
import { exportDossier } from "#lib/server/services/journal/dossiers.js";
import { isUuid } from "#lib/shared/utils.js";

// Le journal d'un dossier, anonymisé, pour en faire un test de régression
export async function GET({ url, locals }) {
  requireAdmin(locals);
  const id = url.searchParams.get("id");
  if (!isUuid(id)) throw error(400, "Dossier invalide");
  const dossier = await exportDossier(id);
  if (!dossier) throw error(404, "Dossier introuvable");
  return json(dossier, {
    headers: {
      "content-disposition": `attachment; filename="appel-${dossier.call.code}-${id.slice(0, 8)}.json"`,
    },
  });
}
