// Commande de soirée envoyée avec un cmdId et renvoyée quand l'accusé manque
// (Wi-Fi qui décroche, connexion morte que Socket.io n'a pas encore vue). Le
// serveur reconnaît le renvoi au même cmdId et ne la rejoue pas
// (server/socket/salon/renvoi.js). `tient()` faux : on ne renvoie plus.
export const ESSAIS = 3;
export const ATTENTE_MS = 3000;

export function nouveauCmdId(c = globalThis.crypto) {
  if (c?.randomUUID) return c.randomUUID();
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// Un envoi fait sans place dans la soirée (coupé, ou parti au retour avant
// `place`) est ignoré par le serveur : il ne compte pas comme un essai
export function envoyer(socket, event, payload, opts = {}) {
  const { tient = () => true, place = "salon_joined" } = opts;
  const attente = opts.attente ?? ATTENTE_MS;
  const data = { ...payload, cmdId: nouveauCmdId() };
  const essai = (reste) => {
    const id = socket.connected ? socket.id : null;
    socket.timeout(attente).emit(event, data, (err) => {
      if (!err || !tient()) return;
      if (!socket.connected) socket.once(place, () => tient() && essai(reste));
      else if (id !== socket.id) essai(reste);
      else if (reste > 1) essai(reste - 1);
    });
  };
  essai(ESSAIS);
}

// Manche changée : un renvoi tomberait sur la suivante (buzz sur un autre titre)
export function memeManche(p, ok) {
  const round = p.round;
  return () => p.round === round && ok();
}
