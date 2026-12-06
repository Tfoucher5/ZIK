// @ts-check
// SalonActor : chaque salon traite ses commandes une par une, dans l'ordre
// d'arrivée, même quand l'une attend (extrait Deezer…). Sans file, une
// commande qui attend laisse passer les autres au milieu de son travail.
// Une commande bloquée ne fige pas la soirée : passé LENTE_MS, la suivante part.
// La file vit hors de l'état du salon : elle n'est pas sérialisable.

import { salonQueues as files } from "../../state.js";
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
