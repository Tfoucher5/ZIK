// @ts-check
// Renvoi sûr : un écran qui renvoie une commande de soirée (accusé perdu sur
// un réseau qui coupe) avec le même cmdId reçoit la réponse de la première,
// la commande ne compte pas deux fois. Mémoire par émetteur (la régie et la
// TV, ou un joueur par pseudo) et par commande : un téléphone ne peut ni
// bloquer la commande d'un autre ni lire son accusé. Hors état : après un
// redémarrage, un renvoi rejoue.
import { salonCmdIds } from "../../state.js";

export const PAR_EMETTEUR = 50;
const CMD_ID = /^[\w-]{8,64}$/;

/** @param {unknown} payload */
export function cmdIdOf(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return null;
  const id = /** @type {{ cmdId?: unknown }} */ (payload).cmdId;
  return typeof id === "string" && CMD_ID.test(id) ? id : null;
}

/**
 * Le payload sans son cmdId : les schémas et les handlers ne le voient pas
 * @param {Record<string, unknown>} payload
 */
export function sansCmdId(payload) {
  const reste = { ...payload };
  delete reste.cmdId;
  return reste;
}

/**
 * Qui envoie, stable à la reconnexion ; null si inconnu (pas de renvoi sûr)
 * @param {{ salonCode?: string, salonAdmin?: string, salonRole?: string, salonUsername?: string }} socket
 */
export function emetteurOf(socket) {
  if (socket.salonAdmin && socket.salonAdmin === socket.salonCode)
    return "admin";
  if (socket.salonRole === "player" && socket.salonUsername)
    return `p:${socket.salonUsername}`;
  return null;
}

/** @typedef {{ res: unknown[], done: Promise<void>, fini: () => void }} Vue */

/**
 * La commande déjà vue (sa réponse attend `done`), ou null après l'avoir notée
 * @param {object} salon
 * @param {string} emetteur
 * @param {string} cle commande et cmdId
 * @returns {{ vue: Vue, deja: boolean }}
 */
export function vue(salon, emetteur, cle) {
  let parEmetteur = salonCmdIds.get(salon);
  if (!parEmetteur) salonCmdIds.set(salon, (parEmetteur = new Map()));
  let vues = parEmetteur.get(emetteur);
  if (!vues) parEmetteur.set(emetteur, (vues = new Map()));
  const deja = vues.get(cle);
  if (deja) return { vue: deja, deja: true };
  let fini = () => {};
  /** @type {Promise<void>} */
  const done = new Promise((r) => (fini = () => r()));
  const neuve = { res: [{ ok: true }], done, fini };
  vues.set(cle, neuve);
  if (vues.size > PAR_EMETTEUR) vues.delete(vues.keys().next().value);
  return { vue: neuve, deja: false };
}
