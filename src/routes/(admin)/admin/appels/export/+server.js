import { error, json } from "@sveltejs/kit";
import { requireAdmin } from "#lib/server/middleware/adminActions.js";
import {
  callWindow,
  loadDossier,
} from "#lib/server/services/journal/dossiers.js";

// Le journal d'un dossier en JSON, pour en faire un test de régression
export async function GET({ url, locals }) {
  requireAdmin(locals);
  const id = url.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) throw error(400, "Dossier invalide");
  const dossier = await loadDossier(id);
  if (!dossier) throw error(404, "Dossier introuvable");
  const { from, to } = callWindow(dossier.call);
  const events = dossier.events.filter((e) => e.t >= from && e.t <= to);
  return json(
    { call: dossier.call, events },
    {
      headers: {
        "content-disposition": `attachment; filename="appel-${dossier.call.code}-${id.slice(0, 8)}.json"`,
      },
    },
  );
}
