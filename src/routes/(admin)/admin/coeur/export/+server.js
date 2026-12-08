import { error, json } from "@sveltejs/kit";
import { requireAdmin } from "#lib/server/middleware/adminActions.js";
import { exportSalon } from "#lib/server/services/journal/dossiers.js";
import { salonRooms } from "#lib/server/state.js";
import { codeOf } from "#lib/server/socket/salon/heart.js";

// Le journal d'un salon ouvert, anonymisé, pour en faire un test de régression
export async function GET({ url, locals }) {
  requireAdmin(locals);
  const code = codeOf(url.searchParams.get("code"));
  const id = code && salonRooms[code]?.journalId;
  if (!id) throw error(404, "Salon fermé ou sans journal");
  return json(await exportSalon(id, code), {
    headers: {
      "content-disposition": `attachment; filename="salon-${code}-${id.slice(0, 8)}.json"`,
    },
  });
}
