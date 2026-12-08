import { getAdminClient } from "../../config.js";
import { analytics, newAnalytics } from "../../state.js";
import { grade } from "../health/levels.js";

// Tampon de la mesure d'audience, partagé par server.js et le build SvelteKit
// (state.js). Une insertion groupée toutes les 10 s ; plein ou base lente, on
// jette : une soirée n'attend jamais une statistique.

export const FLUSH_MS = 10_000;
export const MAX_QUEUE = 5000;
// Le navigateur ne remplit jamais tout : le reste est gardé aux moments des soirées
export const MAX_CLIENT = 4000;
const CHUNK = 1000;
const TIMEOUT_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_EVERY_MS = 15 * 60 * 1000;
const STAFF_MS = 5 * 60 * 1000;
let lastWarn = 0;
let staffCache = null;

export function enqueue(row, now = Date.now(), { client = false } = {}) {
  if (analytics.queue.length >= (client ? MAX_CLIENT : MAX_QUEUE)) {
    analytics.dropped++;
    return false;
  }
  if (!analytics.queue.length) analytics.oldest = now;
  analytics.queue.push(row);
  return true;
}

function warn(message) {
  if (Date.now() - lastWarn < WARN_EVERY_MS) return;
  lastWarn = Date.now();
  console.warn("[mesure]", message);
}

async function write(db, rows) {
  try {
    const { error } = await db()
      .schema("ops")
      .rpc("record_events", { p_rows: rows })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error) throw new Error(error.message);
    return rows.length;
  } catch (e) {
    analytics.dropped += rows.length;
    analytics.lastError = String(e?.message ?? e).slice(0, 200);
    warn(analytics.lastError);
    return 0;
  }
}

// Comptes admin, relus toutes les 5 min. Illisibles : la dernière liste, sinon personne
async function staffIds(db) {
  if (staffCache && Date.now() - staffCache.at < STAFF_MS)
    return staffCache.ids;
  try {
    const { data, error } = await db()
      .from("profiles")
      .select("id")
      .eq("role", "super_admin")
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error) throw new Error(error.message);
    staffCache = { at: Date.now(), ids: new Set(data.map((p) => p.id)) };
  } catch (e) {
    warn(`comptes admin illisibles : ${e?.message ?? e}`);
    return staffCache?.ids ?? new Set();
  }
  return staffCache.ids;
}

/**
 * Envoie le tampon en base. Une écriture encore en cours : on attend le tour
 * suivant. Les moments des soirées partent à part : un lot du navigateur
 * refusé ne les emporte pas.
 */
export async function flush({ db = () => getAdminClient() } = {}) {
  if (analytics.flushing || !analytics.queue.length) return 0;
  analytics.flushing = true;
  const queued = analytics.queue.splice(0);
  analytics.oldest = null;
  analytics.lastError = null;
  const start = Date.now();
  let sent = 0;
  try {
    // Soirées animées par un compte admin écartées ; le compte de l'hôte ne part jamais
    const staff = queued.some((r) => r.host) ? await staffIds(db) : null;
    const rows = queued.filter((r) => !staff?.has(r.host));
    for (const r of rows) delete r.host;
    const lots = [];
    for (const group of [
      rows.filter((r) => !r.visitor),
      rows.filter((r) => r.visitor),
    ])
      for (let i = 0; i < group.length; i += CHUNK)
        lots.push(group.slice(i, i + CHUNK));
    for (const lot of lots) sent += await write(db, lot);
    analytics.lastMs = Date.now() - start;
  } finally {
    analytics.flushing = false;
  }
  return sent;
}

export async function nightly(db = () => getAdminClient()) {
  try {
    const { error } = await db().schema("ops").rpc("events_nightly");
    if (error) throw new Error(error.message);
  } catch (e) {
    warn(`totaux du jour : ${e?.message ?? e}`);
  }
}

// Totaux des deux derniers jours recalculés et purge : au démarrage puis chaque jour
export function startAnalytics() {
  setInterval(flush, FLUSH_MS).unref?.();
  setTimeout(nightly, 60_000).unref?.();
  setInterval(nightly, DAY_MS).unref?.();
}

/** Sonde « Mesure d'audience » : en attente, jetés depuis le passage d'avant, retard d'écriture. */
export async function audienceProbe(now = Date.now()) {
  const { queue, oldest, dropped, lastError, lastMs } = analytics;
  const jetes = dropped - analytics.droppedSeen;
  analytics.droppedSeen = dropped;
  const retard = queue.length ? now - oldest : 0;
  const parts = [`${queue.length} en attente`];
  if (jetes) parts.push(`${jetes} jeté${jetes > 1 ? "s" : ""}`);
  if (lastMs != null) parts.push(`dernière écriture en ${lastMs} ms`);
  if (lastError) parts.push(lastError);
  // Jamais d'incident : une mesure perdue ne gêne aucune soirée
  return {
    result: jetes || lastError ? "warn" : grade(retard, 30_000, Infinity),
    value: queue.length,
    detail: parts.join(", "),
  };
}

export function resetAnalytics() {
  Object.assign(analytics, newAnalytics());
  lastWarn = 0;
  staffCache = null;
}
