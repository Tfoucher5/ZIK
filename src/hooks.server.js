import {
  getMaintenance,
  maintenanceHtml,
  readAdminToken,
  ADMIN_COOKIE,
} from "#lib/server/maintenance.js";
import { getAdminClient } from "#lib/server/config.js";
import { isTrackableVisit, buildVisitRow } from "#lib/server/visitSource.js";
import { dropOverriddenMeta } from "#lib/server/defaultMeta.js";
import { permanentRedirect } from "#lib/server/redirects.js";
import { version } from "$app/environment";

const ADMIN_LOGIN = "/admin/connexion";
const ADMIN_LOGIN_ROUTE = `/(admin)${ADMIN_LOGIN}`;
const MAINTENANCE_EXEMPT = ["/admin", "/api/admin", "/api/stripe"];

// Pages privées : jamais indexées. On le dit par en-tête plutôt que dans
// robots.txt, qui est public et révélerait leur existence à tout le monde.
const PRIVATE_PATHS = [
  "/admin",
  "/api",
  "/salon/host",
  "/salon/regie",
  "/settings",
];

const VISIT_COOKIE = "zik_src";
const VISIT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Enregistre la provenance d'un visiteur, une seule fois par navigateur.
// Le cookie ne porte qu'un drapeau : il sert à ne pas recompter la même
// personne à chaque page, pas à l'identifier.
function recordVisitSource(event) {
  if (event.cookies.get(VISIT_COOKIE)) return;

  const trackable = isTrackableVisit({
    method: event.request.method,
    pathname: event.url.pathname,
    userAgent: event.request.headers.get("user-agent"),
    accept: event.request.headers.get("accept"),
  });
  if (!trackable) return;

  event.cookies.set(VISIT_COOKIE, "1", {
    path: "/",
    maxAge: VISIT_COOKIE_MAX_AGE,
    httpOnly: true,
    sameSite: "lax",
    secure: event.url.protocol === "https:",
  });

  try {
    getAdminClient()
      .schema("ops")
      .from("visit_sources")
      .insert(buildVisitRow(event))
      .then(({ error }) => {
        if (error) console.error("[visit_sources]", error.message);
      });
  } catch (err) {
    console.error("[visit_sources]", err.message);
  }
}

// Taille bornée : une entrée par route et par admin
const dernierAcces = new Map();
const ACCES_GET_MS = 60_000;

// Une ligne dans les logs Railway, jamais de query string. Les pages admin se
// rafraîchissent toutes seules : un GET par minute, par route et par admin, et
// de même pour les requêtes sans session admin. Les écritures d'un admin sont
// toutes notées.
function logAdminAccess(event, routeId) {
  const method = event.request.method;
  const suivie =
    (routeId?.startsWith("/(admin)/") && routeId !== ADMIN_LOGIN_ROUTE) ||
    (routeId?.startsWith("/(site)/api/admin/") && method !== "GET");
  if (!suivie) return;
  const ligne = `[admin-acces] ${method} ${routeId} admin=${event.locals.adminId ?? "aucun"}`;
  if (method === "GET" || !event.locals.adminId) {
    if (Date.now() - (dernierAcces.get(ligne) ?? 0) < ACCES_GET_MS) return;
    dernierAcces.set(ligne, Date.now());
  }
  console.info(ligne);
}

export async function handle({ event, resolve }) {
  const path = event.url.pathname;
  const moved = permanentRedirect(path);
  if (moved)
    return new Response(null, {
      status: 301,
      headers: { location: moved + event.url.search },
    });

  event.locals.adminId = readAdminToken(event.cookies.get(ADMIN_COOKIE));
  const isAdmin = !!event.locals.adminId;

  // Les pages admin chargent leurs données côté serveur : sans le cookie
  // admin, rien n'est rendu, on passe d'abord par la page de connexion.
  // Sur route.id et pas sur le chemin : le routeur décode l'adresse, pas
  // url.pathname, et /%61dmin mène aussi à l'admin.
  const routeId = event.route.id;
  logAdminAccess(event, routeId);
  if (
    !isAdmin &&
    routeId?.startsWith("/(admin)/") &&
    routeId !== ADMIN_LOGIN_ROUTE
  ) {
    // Une requête de données (__data.json) repart aussi en 303 : SvelteKit en
    // fait une redirection sans données, le clic vers l'admin mène à la connexion
    if (event.request.method !== "GET")
      return new Response("Accès refusé", { status: 403 });
    return Response.redirect(
      new URL(
        `${ADMIN_LOGIN}?next=${encodeURIComponent(path + event.url.search)}`,
        event.url,
      ),
      303,
    );
  }

  const exempt = MAINTENANCE_EXEMPT.some((p) => path.startsWith(p)) || isAdmin;
  if (!exempt) {
    const maintenance = await getMaintenance();
    if (maintenance?.enabled) {
      return new Response(maintenanceHtml(maintenance.message), {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Retry-After": "600",
          "Cache-Control": "no-store",
        },
      });
    }
  }

  recordVisitSource(event);

  const response = await resolve(event, {
    transformPageChunk: ({ html }) =>
      dropOverriddenMeta(html).replaceAll("%zik.version%", version),
  });
  // Empêche les iframes (YouTube) d'accéder à l'API Media Session
  // → le titre de la chanson ne peut plus apparaître dans les contrôles système iOS/Android
  response.headers.set("Permissions-Policy", "mediasession=(self)");
  if (PRIVATE_PATHS.some((p) => path === p || path.startsWith(p + "/")))
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

// Seules les exceptions du code sont des erreurs serveur : les 404 des robots
// (/.git, /wp-admin…) et les error(4xx) rempliraient le journal de l'admin
export function handleError({ kind, error, event }) {
  if (kind !== "unknown") return;
  console.error(`[500] ${event.request.method} ${event.url.pathname}\n`, error);
}
