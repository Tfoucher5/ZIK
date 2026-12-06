// @ts-check
// SalonActor : chaque salon traite ses commandes une par une, dans l'ordre
// d'arrivée, même quand l'une attend (extrait Deezer…). Sans file, une
// commande qui attend laisse passer les autres au milieu de son travail.
// Une commande bloquée ne fige pas la soirée : passé LENTE_MS, la suivante part.
// La file vit hors de l'état du salon : elle n'est pas sérialisable.

import { salonQueues as files } from "../../state.js";

export const LENTE_MS = 8000;

// Arrivées d'écrans : elles attendent le réseau (compte du joueur, reprise
// depuis la base) et un téléphone peut les renvoyer en boucle. Hors file,
// comme avant : sinon il tiendrait la régie, les réponses et les minuteurs.
export const HORS_FILE = new Set([
  "salon_join_host",
  "salon_join_control",
  "salon_join_player",
]);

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
