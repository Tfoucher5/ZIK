// @ts-check
// SalonActor : chaque salon traite ses commandes une par une, dans l'ordre
// d'arrivée, même quand l'une attend (extrait Deezer…). Sans file, une
// commande qui attend laisse passer les autres au milieu de son travail.
// Une commande bloquée ne fige pas la soirée : passé LENTE_MS, la suivante part.
// La file vit hors de l'état du salon : elle n'est pas sérialisable.

import { salonQueues as files, salonCmdIds } from "../../state.js";
import { ROLES } from "../../../shared/protocol/salon.js";

export const LENTE_MS = 8000;

// Seules les commandes de soirée d'un écran déjà placé (contrat : rôle player
// ou admin) passent par la file. Les arrivées, la présence, le jeu en ligne ou
// la déconnexion attendent parfois le réseau et un téléphone peut les renvoyer
// en boucle : en file, il tiendrait la régie, les réponses et les minuteurs.
/** @param {string} name */
export const enFile = (name) =>
  Object.hasOwn(ROLES, name) && ROLES[name] !== "public";

// Commande synchrone et file vide : elle passe tout de suite, comme avant.
// La file n'existe que pendant qu'une commande attend.
/**
 * @param {object} salon
 * @param {() => unknown} fn
 * @param {(enCours: Promise<unknown>) => void} [lente] appelé si la commande
 *   dépasse LENTE_MS, avec la commande qui tourne encore (ses erreurs tardives)
 * @returns {Promise<unknown> | unknown} fini quand fn a fini (ou est dépassée)
 */
export function dispatch(salon, fn, lente) {
  const avant = files.get(salon);
  const tour = avant ? avant.then(() => step(fn, lente)) : step(fn, lente);
  if (!(tour instanceof Promise)) return tour;
  // L'erreur d'une commande reste à son appelant, la file continue
  const suite = tour.then(
    () => {},
    () => {},
  );
  files.set(salon, suite);
  suite.then(() => {
    if (files.get(salon) === suite) files.delete(salon);
  });
  return tour;
}

function step(fn, lente) {
  const res = fn();
  if (!(res instanceof Promise)) return res;
  let minuteur;
  const limite = new Promise((resolve) => {
    minuteur = setTimeout(() => {
      lente?.(res);
      resolve(undefined);
    }, LENTE_MS);
  });
  return Promise.race([res, limite]).finally(() => clearTimeout(minuteur));
}

// Commandes déjà traitées, par cmdId : un écran qui renvoie une commande (son
// accusé perdu sur un réseau qui coupe) reçoit la première réponse, la
// commande ne compte pas deux fois. Les 200 dernières par salon, hors état.
const VUES_MAX = 200;
const CMD_ID = /^[\w-]{8,64}$/;

/** @param {unknown} payload */
export const cmdIdOf = (payload) => {
  const id =
    payload && typeof payload === "object" && "cmdId" in payload
      ? payload.cmdId
      : null;
  return typeof id === "string" && CMD_ID.test(id) ? id : null;
};

/**
 * Première réponse d'une commande déjà vue, ou null (et la note comme vue)
 * @param {object} salon
 * @param {string} cmdId
 * @returns {{ res: unknown[] } | null}
 */
export function dejaVue(salon, cmdId) {
  let vues = salonCmdIds.get(salon);
  if (!vues) salonCmdIds.set(salon, (vues = new Map()));
  const vue = vues.get(cmdId);
  if (vue) return vue;
  vues.set(cmdId, { res: [] });
  if (vues.size > VUES_MAX) vues.delete(vues.keys().next().value);
  return null;
}

/**
 * @param {object} salon
 * @param {string} cmdId
 * @param {unknown[]} res
 */
export function retiens(salon, cmdId, res) {
  const vue = salonCmdIds.get(salon)?.get(cmdId);
  if (vue) vue.res = res;
}
