import { screenLock } from "../../client/wakeLock.js";

// Coupure réseau de cet écran : signalée après un court délai, pour qu'une
// micro-coupure ne fasse pas clignoter la TV devant la salle.
export const LOST_AFTER_MS = 3000;

// `win` : le navigateur annonce la perte de réseau tout de suite, alors que
// Socket.io ne s'en aperçoit qu'au bout de 25 à 45 s sans réponse du serveur
export function watchConnection(
  socket,
  onChange,
  delay = LOST_AFTER_MS,
  win = globalThis.window,
) {
  let timer = null;
  const awake = screenLock(win?.navigator);
  awake.hold();
  const lost = () => {
    clearTimeout(timer);
    timer = setTimeout(() => onChange(true), delay);
  };
  const back = () => {
    clearTimeout(timer);
    onChange(false);
  };
  // Déconnexion voulue (quitter, changer de soirée) : rien à signaler
  socket.on("disconnect", (reason) => {
    if (reason !== "io client disconnect") lost();
    else if (!socket.active) awake.free();
  });
  socket.on("connect", () => {
    awake.hold();
    back();
  });
  const offline = () => lost();
  // Réseau revenu ou écran rallumé : on n'attend pas la prochaine tentative de
  // Socket.io (jusqu'à 5 s). connect() seul ne fait rien pendant cette attente,
  // d'où disconnect() avant. `active` est faux après un départ voulu.
  // Si la connexion n'avait jamais lâché, l'alerte s'efface tout de suite.
  const reconnect = () => {
    if (!socket.connected && socket.active) socket.disconnect().connect();
  };
  const online = () => (socket.connected ? back() : reconnect());
  const visible = () => {
    if (win.document.visibilityState !== "visible") return;
    reconnect();
    if (socket.active) awake.hold();
  };
  // Page ressortie du cache arrière (retour sur l'onglet, iOS surtout) : la
  // connexion d'avant est morte même si le client la croit ouverte. On repart
  // de zéro, `connect` renvoie la demande de jonction et l'état revient.
  // Serveur injoignable à ce moment : bandeau de coupure, écran gardé allumé.
  const restored = (e) => {
    if (!e.persisted || !socket.active) return;
    socket.disconnect().connect();
    lost();
    awake.hold();
  };
  win?.addEventListener("offline", offline);
  win?.addEventListener("online", online);
  win?.document?.addEventListener("visibilitychange", visible);
  win?.addEventListener("pageshow", restored);
  return () => {
    clearTimeout(timer);
    awake.free();
    win?.removeEventListener("pageshow", restored);
    win?.removeEventListener("offline", offline);
    win?.removeEventListener("online", online);
    win?.document?.removeEventListener("visibilitychange", visible);
  };
}
