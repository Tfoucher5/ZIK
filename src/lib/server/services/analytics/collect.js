import { cleanEvent } from "../../../shared/analytics/events.js";
import { normalizePath } from "../../../shared/analytics/paths.js";
import { checkRateLimit } from "../../middleware/auth.js";
import { isBot, resolveSource } from "../../visitSource.js";
import { enqueue } from "./buffer.js";
import { VERSION } from "./track.js";

// Lot envoyé par le navigateur sur /api/e :
// { v: visiteur, s: session, r: referrer d'arrivée, u: utm_source, e: [{ n, p, d, x }] }
// d : « il y a d ms », l'heure vient du serveur. Rien n'est gardé de la
// requête elle-même (ni IP ni navigateur) : l'IP ne sert qu'au plafond.

export const MAX_BODY = 16_384;
export const MAX_EVENTS = 50;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// Budgets en événements par minute : un script ne remplit pas le tampon
const IP_REQUESTS = 600;
const IP_EVENTS = 600;
const VISITOR_EVENTS = 120;
const WINDOW_MS = 60_000;

export function deviceOf(userAgent) {
  if (/ipad|tablet|android(?!.*mobile)/i.test(userAgent)) return "tablette";
  if (/mobi|iphone|android/i.test(userAgent)) return "mobile";
  return "pc";
}

function sourceOf(referrer, utm) {
  const r = typeof referrer === "string" ? referrer.slice(0, 200) : "";
  const params = new URLSearchParams();
  if (typeof utm === "string" && utm)
    params.set("utm_source", utm.slice(0, 60));
  const source = resolveSource(r, params).source;
  return source.replace(/[^a-z0-9._-]/g, "").slice(0, 60) || null;
}

function allow(key, max) {
  try {
    checkRateLimit(key, max, WINDOW_MS);
    return true;
  } catch {
    return false;
  }
}

/** Lignes prêtes pour ops.events, ou [] si le lot est refusé. */
export function parseBatch(body, { userAgent, now = Date.now() }) {
  if (!body || typeof body !== "object" || isBot(userAgent)) return [];
  const { v, s, r, u, e } = body;
  if (typeof v !== "string" || typeof s !== "string") return [];
  if (!UUID.test(v) || !UUID.test(s) || !Array.isArray(e)) return [];
  const common = {
    visitor: v,
    session: s,
    source: sourceOf(r, u),
    device: deviceOf(userAgent),
    version: VERSION,
  };
  const rows = [];
  for (const ev of e.slice(0, MAX_EVENTS)) {
    if (typeof ev?.n !== "string") continue;
    const props = cleanEvent(ev?.n, ev?.x, { client: true });
    const d = ev?.d;
    if (!props || !Number.isInteger(d) || d < 0 || d > MAX_AGE_MS) continue;
    rows.push({
      ...common,
      name: ev.n,
      at: new Date(now - d).toISOString(),
      page: normalizePath(ev.p),
      props,
    });
  }
  return rows;
}

/**
 * Corps brut reçu par /api/e → tampon. Ne lève jamais : la réponse est la
 * même (204) quoi qu'il arrive.
 */
export function receive(text, { ip, userAgent, now = Date.now() }) {
  try {
    if (typeof text !== "string" || text.length > MAX_BODY) return 0;
    if (!allow(`mesure:req:${ip}`, IP_REQUESTS)) return 0;
    const rows = parseBatch(JSON.parse(text), { userAgent, now });
    return rows.filter(
      (row) =>
        allow(`mesure:ip:${ip}`, IP_EVENTS) &&
        allow(`mesure:v:${row.visitor}`, VISITOR_EVENTS) &&
        enqueue(row, now, { client: true }),
    ).length;
  } catch {
    return 0;
  }
}
