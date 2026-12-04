import { getAdminClient } from "../../config.js";
import { analytics } from "../../state.js";
import { grade } from "../health/levels.js";

// Tampon de la mesure d'audience, partagé par server.js et le build SvelteKit
// (state.js). Une insertion groupée toutes les 10 s ; plein ou base lente, on
// jette : une soirée n'attend jamais une statistique.

export const FLUSH_MS = 10_000;
export const MAX_QUEUE = 5000;
const CHUNK = 1000;
const TIMEOUT_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_EVERY_MS = 15 * 60 * 1000;
let lastWarn = 0;

export function enqueue(row, now = Date.now()) {
  if (analytics.queue.length >= MAX_QUEUE) {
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

/** Envoie le tampon en base. Une écriture encore en cours : on attend le tour suivant. */
export async function flush({ db = () => getAdminClient() } = {}) {
  if (analytics.flushing || !analytics.queue.length) return 0;
  analytics.flushing = true;
  const rows = analytics.queue.splice(0);
  analytics.oldest = null;
  const start = Date.now();
  let sent = 0;
  try {
    for (; sent < rows.length; sent += CHUNK) {
      const { error } = await db()
        .schema("ops")
        .rpc("record_events", { p_rows: rows.slice(sent, sent + CHUNK) })
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
      if (error) throw new Error(error.message);
    }
    analytics.lastOk = Date.now();
    analytics.lastMs = analytics.lastOk - start;
    analytics.lastError = null;
  } catch (e) {
    analytics.dropped += rows.length - sent;
    analytics.lastError = String(e?.message ?? e).slice(0, 200);
    warn(analytics.lastError);
  } finally {
    analytics.flushing = false;
  }
  return Math.min(sent, rows.length);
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
  Object.assign(analytics, {
    queue: [],
    oldest: null,
    dropped: 0,
    droppedSeen: 0,
    lastOk: null,
    lastMs: null,
    lastError: null,
    flushing: false,
  });
  lastWarn = 0;
}
