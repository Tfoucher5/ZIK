// @ts-check
import { now } from "./clock.js";

// Minuteurs d'une partie : leur échéance est une donnée de l'état
// (game.timers, sérialisable, lue par /admin/coeur), le setTimeout reste à
// côté (game._alarms) et ne part jamais dans l'instantané.
//   break       décompte avant la manche suivante ou la première (timers.js)
//   musicReady  filet si la TV ne dit pas que la musique joue (rounds.js)
//   outage      nouvel essai pendant une panne de musique (outage.js)

/** @typedef {"break" | "musicReady" | "outage"} AlarmType */
/** @typedef {{ type: AlarmType, dueAt: number }} Alarm */

/**
 * @param {import("./shape.js").Game} game
 * @param {AlarmType} type
 */
function drop(game, type) {
  if (game._alarms) delete game._alarms[type];
  game.timers = (game.timers ?? []).filter((t) => t.type !== type);
}

/**
 * Arme (ou réarme) le minuteur `type` : `fn` part dans `ms`
 * @param {import("./shape.js").Game} game
 * @param {AlarmType} type
 * @param {number} ms
 * @param {() => void} fn
 */
export function arm(game, type, ms, fn) {
  disarm(game, type);
  const handle = setTimeout(() => {
    drop(game, type);
    fn();
  }, ms);
  (game._alarms ??= {})[type] = handle;
  game.timers = [...(game.timers ?? []), { type, dueAt: now() + ms }];
}

/**
 * @param {import("./shape.js").Game} game
 * @param {AlarmType} type
 */
export function disarm(game, type) {
  clearTimeout(game._alarms?.[type]);
  drop(game, type);
}

/** @param {import("./shape.js").Game} game */
export function disarmAll(game) {
  for (const handle of Object.values(game._alarms ?? {})) clearTimeout(handle);
  game._alarms = {};
  game.timers = [];
}

/**
 * @param {import("./shape.js").Game} game
 * @param {AlarmType} type
 */
export const armed = (game, type) => Boolean(game._alarms?.[type]);
