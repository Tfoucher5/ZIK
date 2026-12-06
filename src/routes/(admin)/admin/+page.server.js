import { adminLoad } from "#lib/server/middleware/adminActions.js";
import { getTodo, liveCounts } from "#lib/server/services/admin/board.js";
import {
  cockpitStats,
  liveSalons,
  servicesState,
} from "#lib/server/services/admin/cockpit.js";

async function chargerPage({ url }) {
  const days = url.searchParams.get("j") === "30" ? 30 : 7;
  const [{ items }, stats] = await Promise.all([getTodo(), cockpitStats(days)]);
  return {
    days,
    todo: items,
    stats,
    salons: liveSalons(),
    live: liveCounts(),
    services: servicesState(),
    now: Date.now(),
  };
}

export const load = adminLoad(chargerPage);
