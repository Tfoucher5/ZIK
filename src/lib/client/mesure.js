// Mesure d'audience anonyme, côté navigateur : la file des événements. L'envoi
// (mesureEnvoi.js) se charge après la page et la vide toutes les 10 s.
// Noms et propriétés admis : src/lib/shared/analytics/events.js.

export const OFF_KEY = "zik_mesure_off";
export const ID_KEY = "zik_mesure_id";
const MAX = 200;

export const file = [];
let page = null;
let debut = 0;
let scan = 0;
let coupee = null;

export function mesureCoupee() {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return true;
  }
}

/** Réglage de /confidentialite : coupe l'envoi et oublie l'identifiant. */
export function couperMesure(off) {
  coupee = off;
  try {
    if (!off) return localStorage.removeItem(OFF_KEY);
    localStorage.setItem(OFF_KEY, "1");
    localStorage.removeItem(ID_KEY);
  } catch {
    /* stockage bloqué : la mesure reste coupée pour cette page */
  }
  file.length = 0;
}

export function mesure(n, x) {
  coupee ??= mesureCoupee();
  if (coupee || file.length >= MAX) return;
  file.push({ n, p: page, t: Date.now(), ...(x && { x }) });
}

export function pageQuittee() {
  if (page) mesure("page_quittee", { ms: Date.now() - debut });
  debut = Date.now();
}

// Id de route SvelteKit sans ses groupes : ni code de salon ni identifiant
export function pageVue(routeId) {
  const route = routeId
    ? routeId.replace(/\/\([^/]+\)/g, "") || "/"
    : "/[inconnue]";
  if (route === page) return;
  pageQuittee();
  page = route;
  debut = Date.now();
  mesure("page_vue");
}

export function qrScanne() {
  scan = Date.now();
  mesure("qr_scanne");
}

// Arrivée dans la partie : temps depuis le scan du QR, une fois
export function qrRejoint() {
  if (scan) mesure("qr_rejoint", { ms: Date.now() - scan });
  scan = 0;
}
