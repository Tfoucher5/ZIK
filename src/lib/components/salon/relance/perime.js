import { PROTOCOL } from "../../../shared/protocol/salon.js";
import { zikAnswers } from "./relance.js";
import { salonKey } from "../../../client/salonClient.js";

const KEY = "zik_perime";
// Ce qui lance la partie ou coupe le salon pendant la vérification
const BUSY = new Set([
  "salon_game_starting",
  "salon_countdown",
  "salon_round_start",
  "salon_restarted",
  "salon_server_restart",
  "salon_closed",
  "salon_evening",
]);

function depsParDefaut() {
  return {
    timers: globalThis,
    fetch: (...a) => globalThis.fetch(...a),
    reload: () => location.reload(),
    key: (code) => salonKey(code),
    get loc() {
      return location;
    },
    get doc() {
      return document;
    },
    get storage() {
      return sessionStorage;
    },
    get nav() {
      return navigator;
    },
  };
}

function seen(storage) {
  const list = JSON.parse(storage.getItem(KEY) ?? "[]");
  return Array.isArray(list) ? list : [];
}

// TV ou régie restée sur une ancienne version après une mise en prod :
// rechargée à son arrivée, une seule fois par version, seulement si le
// serveur dit la soirée à l'accueil, que la page elle-même répond (pas la
// maintenance), qu'il n'est pas en plein écran, que la clé est relisible et le stockage de session utilisable
// (sinon il bouclerait). Les téléphones ne sont jamais rechargés : coupés à
// l'accueil, ils perdraient leur équipe, voire leur place dans un salon plein.
export async function reloadIfStale(data, socket, { code, deps } = {}) {
  if (!data?.calm || data.protocol == null || data.protocol === PROTOCOL)
    return false;
  const d = deps ?? depsParDefaut();
  let busy = false;
  const watch = (name) => {
    if (BUSY.has(name)) busy = true;
  };
  try {
    // Plein écran : seul « Prépare la TV » le donne, un rechargement le perdrait
    if (d.doc?.fullscreenElement) return false;
    if (seen(d.storage).includes(data.protocol)) return false;
    const url = new URLSearchParams(d.loc.search);
    if (!code || url.get("code")?.toUpperCase() !== code || !d.key(code))
      return false;
    socket?.onAny?.(watch);
    const page = d.loc.pathname + d.loc.search;
    const ok =
      d.nav.onLine !== false && (await zikAnswers(d.fetch, d.timers, page));
    if (!ok || busy || socket?.connected === false) return false;
    d.storage.setItem(KEY, JSON.stringify([...seen(d.storage), data.protocol]));
    if (!seen(d.storage).includes(data.protocol)) return false;
    d.reload();
    return true;
  } catch {
    return false;
  } finally {
    socket?.offAny?.(watch);
  }
}
