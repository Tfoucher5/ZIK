import { normalizePath } from "../shared/analytics/paths.js";
import {
  ID_KEY,
  couperMesure,
  file,
  mesure,
  mesureCoupee,
  pageQuittee,
} from "./mesure.js";

// Envoi groupé de la mesure d'audience, chargé après la page (Mesure.svelte).
// Identifiant de visiteur tiré au hasard, 13 mois sans prolongation ;
// session propre à l'onglet. Jamais d'IP, d'empreinte ni de texte saisi.

const URL_E = "/api/e";
const SESSION_KEY = "zik_mesure_s";
const TREIZE_MOIS = 395 * 24 * 3600 * 1000;
const LOT = 50;
let lot = null;
let branche = false;

function lire(store, key) {
  try {
    return JSON.parse(store.getItem(key));
  } catch {
    return null;
  }
}

function visiteur(now) {
  let v = lire(localStorage, ID_KEY);
  if (!v?.id || !(v.exp > now)) {
    v = { id: crypto.randomUUID(), exp: now + TREIZE_MOIS };
    localStorage.setItem(ID_KEY, JSON.stringify(v));
  }
  return v.id;
}

// Provenance de l'arrivée : site d'origine (sans chemin), utm_source, ou QR d'une soirée
function session() {
  let s = lire(sessionStorage, SESSION_KEY);
  if (!s?.s) {
    const q = new URLSearchParams(location.search);
    let r = "";
    try {
      r = new URL(document.referrer).origin;
    } catch {
      /* arrivée directe */
    }
    const qr = location.pathname === "/salon/play" && q.has("code");
    s = {
      s: crypto.randomUUID(),
      r,
      u: q.get("utm_source") ?? (qr ? "qr" : ""),
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  return s;
}

export function envoyer(beacon = false) {
  if (!lot || mesureCoupee()) file.length = 0;
  while (file.length) {
    const now = Date.now();
    const e = file
      .splice(0, LOT)
      .map(({ t, ...ev }) => ({ ...ev, d: Math.max(0, now - t) }));
    const body = JSON.stringify({ ...lot, e });
    if (
      beacon &&
      navigator.sendBeacon?.(
        URL_E,
        new Blob([body], { type: "application/json" }),
      )
    )
      continue;
    fetch(URL_E, {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    }).catch(() => {});
  }
}

// Liens internes (zone : data-zone, sinon nav, header ou footer) et boutons
// marqués data-mesure="nom" ; jamais le texte du bouton
function clic(ev) {
  const el = ev.target?.closest?.("a[href], [data-mesure]");
  if (!el) return;
  if (el.dataset.mesure) return mesure("clic_cta", { nom: el.dataset.mesure });
  let url;
  try {
    url = new URL(el.getAttribute("href"), location.href);
  } catch {
    return;
  }
  if (url.origin !== location.origin) return;
  const zone =
    el.closest("[data-zone]")?.dataset.zone ??
    el.closest("nav, header, footer")?.localName ??
    "page";
  mesure("clic_lien", { vers: normalizePath(url.pathname), zone });
}

export function demarrer() {
  if (lot || mesureCoupee()) return;
  try {
    lot = { v: visiteur(Date.now()), ...session() };
  } catch {
    // Stockage bloqué ou contexte non sécurisé : pas d'identifiant, pas de mesure
    file.length = 0;
    return;
  }
  if (branche) return;
  branche = true;
  setInterval(envoyer, 10_000);
  addEventListener("click", clic, true);
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") envoyer(true);
  });
  addEventListener("pagehide", () => {
    pageQuittee();
    envoyer(true);
  });
}

/** Réglage de /confidentialite : coupe ou reprend la mesure sur ce navigateur. */
export function opposer(off) {
  couperMesure(off);
  if (!off) return demarrer();
  lot = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* stockage bloqué : rien à effacer */
  }
}
