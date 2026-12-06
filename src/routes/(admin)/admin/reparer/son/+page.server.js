import { adminLoad } from "#lib/server/middleware/adminActions.js";
import { deskPage, FILES } from "#lib/server/services/admin/soundDesk.js";

export const load = adminLoad(async ({ url }) => {
  const f = url.searchParams.get("f");
  const file = FILES.includes(f) ? f : FILES[0];
  return { file, ...(await deskPage(file)) };
});
