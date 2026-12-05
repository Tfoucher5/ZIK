import { PROTOCOL } from "../../shared/protocol/salon.js";

// Écran resté sur une ancienne version du site après une mise à jour : il se
// recharge à son arrivée si la soirée est calme (accueil ou fin de partie),
// jamais en pleine manche. Une seule fois par version, pour ne pas boucler
// pendant un déploiement où l'ancien serveur répond encore.

const CALM = [undefined, "lobby", "gameover"];
const KEY = "zik_protocol_reload";

export function reloadIfStale(
  data,
  { mine = PROTOCOL, win = globalThis.window } = {},
) {
  const theirs = data?.protocol;
  if (!Number.isInteger(theirs) || theirs === mine) return false;
  if (!CALM.includes(data.phase)) return false;
  try {
    if (win?.sessionStorage?.getItem(KEY) === String(theirs)) return false;
    win?.sessionStorage?.setItem(KEY, String(theirs));
  } catch {
    // Stockage refusé (navigation privée) : on recharge quand même une fois
  }
  win?.location?.reload();
  return true;
}
