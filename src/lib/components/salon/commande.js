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

// Protocole à partir duquel le serveur reconnaît un renvoi (renvoi.js)
export const RENVOI_DEPUIS = 2;

// `protocole` : celui que le serveur a annoncé à l'arrivée. Un serveur plus
// ancien (retour arrière de la prod) rejouerait chaque renvoi : un seul envoi,
// sans cmdId, comme avant
export function envoyer(socket, event, payload, opts = {}) {
  if (!((opts.protocole ?? 0) >= RENVOI_DEPUIS))
    return void socket.emit(event, payload);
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
export function memeManche(p, ok = () => true) {
  const round = p.round;
  return () => p.round === round && ok();
}

// Commandes qui visent la manche en cours : pas de renvoi une fois changée
const DE_MANCHE = new Set([
  "salon_video_failed",
  "salon_reveal",
  "salon_next_round",
  "salon_pause",
  "salon_resume",
  "salon_end_game",
  "salon_restart",
]);
// Sans renvoi : curseur de volume (un envoi par cran, le dernier compte) et
// ce qui ne dit pas quel titre ou quel buzz il vise (un titre remplacé garde
// son numéro de manche). La TV redit « musique prête » en rechargeant le
// média ; un jugement perdu laisse ses boutons
const SANS_RENVOI = new Set([
  "salon_music_ready",
  "salon_buzz_judge",
  "salon_volume",
]);

// Envoi d'une commande de la TV ou de la régie (`ecran` porte socket, round
// et le protocole annoncé à l'arrivée)
export function commandeEcran(ecran, place) {
  return (event, payload = {}) => {
    const socket = ecran.socket;
    if (!socket) return;
    if (SANS_RENVOI.has(event)) return void socket.emit(event, payload);
    // Signalement sans manche : il vise le titre en cours
    const deManche =
      DE_MANCHE.has(event) ||
      (event === "salon_report_video" && payload.round == null);
    const tient = deManche ? memeManche(ecran) : undefined;
    envoyer(socket, event, payload, {
      place,
      tient,
      protocole: ecran.protocole,
    });
  };
}
