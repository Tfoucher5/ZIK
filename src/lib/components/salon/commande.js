// Commande de soirée envoyée avec un cmdId et renvoyée quand l'accusé manque
// (Wi-Fi qui décroche, connexion morte que Socket.io n'a pas encore vue). Le
// serveur reconnaît le renvoi au même cmdId et ne la rejoue pas
// (server/socket/salon/renvoi.js). Plus rien ne part quand `tient()` est faux
// ou que le geste a plus de AGE_MAX_MS.
export const ATTENTE_MS = 3000;
export const AGE_MAX_MS = 10000;
// Anti-spam des réponses côté serveur : 300 ms entre deux
export const ECART_MS = 350;

const places = new WeakMap(); // socket → id du socket qui a sa place
const enAttente = new WeakMap(); // socket → renvois prévus au retour

export function nouveauCmdId(c = globalThis.crypto) {
  if (c?.randomUUID) return c.randomUUID();
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// Le serveur ignore un envoi fait sans place dans la soirée : coupé, ou
// reconnecté mais pas encore rejoint. On attend `place`, puis on renvoie
// dans l'ordre des gestes, espacés
function suivrePlace(socket, place) {
  if (places.has(socket)) return;
  places.set(socket, socket.id);
  socket.on(place, () => places.set(socket, socket.id));
}

export function envoyer(socket, event, payload, opts = {}) {
  const { tient = () => true, place = "salon_joined", now = Date.now } = opts;
  const attente = opts.attente ?? ATTENTE_MS;
  const fin = now() + AGE_MAX_MS;
  const vivant = () => now() < fin && tient();
  const data = { ...payload, cmdId: nouveauCmdId() };
  suivrePlace(socket, place);
  const auRetour = () => {
    if (!vivant()) return;
    const rang = enAttente.get(socket) ?? 0;
    enAttente.set(socket, rang + 1);
    setTimeout(() => {
      enAttente.set(socket, Math.max(0, (enAttente.get(socket) ?? 1) - 1));
      if (vivant()) essai();
    }, rang * ECART_MS);
  };
  const essai = () =>
    socket.timeout(attente).emit(event, data, (err) => {
      if (!err || !vivant()) return;
      if (socket.connected && socket.id === places.get(socket)) essai();
      else socket.once(place, auRetour);
    });
  essai();
}

// Manche changée : un renvoi tomberait sur le titre suivant
export function memeManche(p, ok) {
  const round = p.round;
  return () => p.round === round && ok();
}
